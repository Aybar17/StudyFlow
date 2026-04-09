<?php

namespace App\Service;

use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Contracts\HttpClient\Exception\DecodingExceptionInterface;
use Symfony\Contracts\HttpClient\Exception\TransportExceptionInterface;
use Symfony\Contracts\HttpClient\HttpClientInterface;

final class OpenAiStudyMaterialGenerator
{
    private const int MAX_SOURCE_LENGTH = 24000;

    public function __construct(
        private readonly HttpClientInterface $httpClient,
        #[Autowire('%env(string:OPENAI_API_KEY)%')]
        private readonly string $apiKey,
        #[Autowire('%env(string:OPENAI_MODEL)%')]
        private readonly string $model,
    ) {
    }

    public function isConfigured(): bool
    {
        return trim($this->apiKey) !== '';
    }

    /**
     * @return array{
     *     summary_title: string,
     *     summary_content: string,
     *     questions: list<array{
     *         enunciado: string,
     *         opcion_a: string,
     *         opcion_b: string,
     *         opcion_c: string,
     *         opcion_d: string,
     *         respuesta_correcta: string,
     *         dificultad: int
     *     }>
     * }
     */
    public function generateStudyMaterial(
        string $sourceText,
        string $documentName,
        ?string $topicName = null,
        ?string $subjectName = null,
    ): array {
        if (!$this->isConfigured()) {
            throw new \RuntimeException('Configura OPENAI_API_KEY para activar la generación con IA.');
        }

        $normalizedText = $this->normalizeSourceText($sourceText);

        if ($normalizedText === '') {
            throw new \RuntimeException('No hay texto suficiente para generar el material de estudio.');
        }

        $payload = [
            'model' => trim($this->model) !== '' ? trim($this->model) : 'gpt-5-mini',
            'input' => [
                [
                    'role' => 'system',
                    'content' => implode(' ', [
                        'Eres un asistente educativo para una app de estudio.',
                        'Debes responder siempre en espanol claro.',
                        'Trabaja solo con la informacion del texto proporcionado.',
                        'Genera un resumen fiel y 5 preguntas tipo test con cuatro opciones.',
                        'No inventes datos que no aparezcan en el contenido fuente.',
                    ]),
                ],
                [
                    'role' => 'user',
                    'content' => $this->buildPrompt($normalizedText, $documentName, $topicName, $subjectName),
                ],
            ],
            'text' => [
                'format' => [
                    'type' => 'json_schema',
                    'name' => 'study_material',
                    'strict' => true,
                    'schema' => $this->buildResponseSchema(),
                ],
            ],
        ];

        try {
            $response = $this->httpClient->request('POST', 'https://api.openai.com/v1/responses', [
                'headers' => [
                    'Authorization' => 'Bearer '.$this->apiKey,
                    'Content-Type' => 'application/json',
                ],
                'json' => $payload,
                'timeout' => 120,
            ]);

            $statusCode = $response->getStatusCode();
            $data = $response->toArray(false);
        } catch (TransportExceptionInterface $exception) {
            throw new \RuntimeException('No se pudo conectar con OpenAI. Revisa tu conexion e intentalo de nuevo.', 0, $exception);
        } catch (DecodingExceptionInterface $exception) {
            throw new \RuntimeException('La respuesta de OpenAI no se pudo interpretar correctamente.', 0, $exception);
        }

        if ($statusCode >= 400) {
            $errorMessage = is_array($data['error'] ?? null)
                ? trim((string) ($data['error']['message'] ?? ''))
                : '';

            throw new \RuntimeException(
                $errorMessage !== ''
                    ? 'OpenAI devolvio un error: '.$errorMessage
                    : 'OpenAI no pudo generar el material solicitado.'
            );
        }

        $jsonPayload = $this->extractStructuredJson($data);

        if ($jsonPayload === null) {
            throw new \RuntimeException('OpenAI no devolvio contenido estructurado util para generar el material.');
        }

        try {
            $decodedPayload = json_decode($jsonPayload, true, 512, JSON_THROW_ON_ERROR);
        } catch (\JsonException $exception) {
            throw new \RuntimeException('El contenido generado por OpenAI no tiene un formato JSON valido.', 0, $exception);
        }

        return $this->sanitizeMaterial($decodedPayload, $documentName);
    }

    private function normalizeSourceText(string $sourceText): string
    {
        $normalizedText = preg_replace("/\R{3,}/u", "\n\n", trim($sourceText)) ?? trim($sourceText);
        $length = iconv_strlen($normalizedText, 'UTF-8');

        if ($length === false || $length <= self::MAX_SOURCE_LENGTH) {
            return $normalizedText;
        }

        $truncatedText = iconv_substr($normalizedText, 0, self::MAX_SOURCE_LENGTH, 'UTF-8');

        return rtrim($truncatedText ?: $normalizedText)."\n\n[Texto truncado para controlar el coste de la generacion.]";
    }

    private function buildPrompt(
        string $sourceText,
        string $documentName,
        ?string $topicName,
        ?string $subjectName,
    ): string {
        $context = [
            'Nombre del documento: '.$documentName,
        ];

        if ($topicName !== null && $topicName !== '') {
            $context[] = 'Tema: '.$topicName;
        }

        if ($subjectName !== null && $subjectName !== '') {
            $context[] = 'Materia: '.$subjectName;
        }

        $instructions = [
            'Tareas:',
            '1. Crear un titulo breve y util para el resumen.',
            '2. Crear un resumen claro de estudio en 2 a 4 parrafos.',
            '3. Crear exactamente 5 preguntas tipo test.',
            '4. Cada pregunta debe tener opciones plausibles A, B, C y D.',
            '5. La respuesta_correcta debe ser solo una letra: A, B, C o D.',
            '6. La dificultad debe ser un numero entero entre 1 y 5.',
            '7. Usa solo informacion presente en el texto.',
        ];

        return implode("\n", [
            implode("\n", $context),
            '',
            implode("\n", $instructions),
            '',
            'Texto fuente:',
            $sourceText,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function buildResponseSchema(): array
    {
        return [
            'type' => 'object',
            'properties' => [
                'summary_title' => [
                    'type' => 'string',
                ],
                'summary_content' => [
                    'type' => 'string',
                ],
                'questions' => [
                    'type' => 'array',
                    'minItems' => 5,
                    'maxItems' => 5,
                    'items' => [
                        'type' => 'object',
                        'properties' => [
                            'enunciado' => ['type' => 'string'],
                            'opcion_a' => ['type' => 'string'],
                            'opcion_b' => ['type' => 'string'],
                            'opcion_c' => ['type' => 'string'],
                            'opcion_d' => ['type' => 'string'],
                            'respuesta_correcta' => [
                                'type' => 'string',
                                'enum' => ['A', 'B', 'C', 'D'],
                            ],
                            'dificultad' => [
                                'type' => 'integer',
                                'minimum' => 1,
                                'maximum' => 5,
                            ],
                        ],
                        'required' => [
                            'enunciado',
                            'opcion_a',
                            'opcion_b',
                            'opcion_c',
                            'opcion_d',
                            'respuesta_correcta',
                            'dificultad',
                        ],
                        'additionalProperties' => false,
                    ],
                ],
            ],
            'required' => ['summary_title', 'summary_content', 'questions'],
            'additionalProperties' => false,
        ];
    }

    /**
     * @param array<string, mixed> $responseData
     */
    private function extractStructuredJson(array $responseData): ?string
    {
        if (is_string($responseData['output_text'] ?? null)) {
            return $this->stripCodeFence($responseData['output_text']);
        }

        foreach ($responseData['output'] ?? [] as $outputItem) {
            if (!is_array($outputItem)) {
                continue;
            }

            foreach ($outputItem['content'] ?? [] as $contentItem) {
                if (!is_array($contentItem)) {
                    continue;
                }

                if (($contentItem['type'] ?? null) === 'refusal') {
                    throw new \RuntimeException('La IA rechazo la solicitud. Prueba con otro documento o con un texto mas claro.');
                }

                if (($contentItem['type'] ?? null) === 'output_text' && is_string($contentItem['text'] ?? null)) {
                    return $this->stripCodeFence($contentItem['text']);
                }

                if (($contentItem['type'] ?? null) === 'json' && is_array($contentItem['json'] ?? null)) {
                    return json_encode($contentItem['json'], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
                }
            }
        }

        return null;
    }

    /**
     * @param mixed $decodedPayload
     *
     * @return array{
     *     summary_title: string,
     *     summary_content: string,
     *     questions: list<array{
     *         enunciado: string,
     *         opcion_a: string,
     *         opcion_b: string,
     *         opcion_c: string,
     *         opcion_d: string,
     *         respuesta_correcta: string,
     *         dificultad: int
     *     }>
     * }
     */
    private function sanitizeMaterial(mixed $decodedPayload, string $documentName): array
    {
        if (!is_array($decodedPayload)) {
            throw new \RuntimeException('La IA devolvio un formato inesperado al generar el material.');
        }

        $summaryTitle = $this->truncateToLength(
            $this->cleanString($decodedPayload['summary_title'] ?? '') ?: 'Resumen de '.$documentName,
            255
        );
        $summaryContent = $this->cleanString($decodedPayload['summary_content'] ?? '');
        $questions = $decodedPayload['questions'] ?? null;

        if ($summaryContent === '' || !is_array($questions) || $questions === []) {
            throw new \RuntimeException('La IA no devolvio un resumen y preguntas validos.');
        }

        $normalizedQuestions = [];

        foreach ($questions as $question) {
            if (!is_array($question)) {
                continue;
            }

            $correctAnswer = strtoupper($this->truncateToLength($this->cleanString($question['respuesta_correcta'] ?? ''), 1));

            if (!in_array($correctAnswer, ['A', 'B', 'C', 'D'], true)) {
                continue;
            }

            $normalizedQuestions[] = [
                'enunciado' => $this->cleanString($question['enunciado'] ?? ''),
                'opcion_a' => $this->truncateToLength($this->cleanString($question['opcion_a'] ?? ''), 255),
                'opcion_b' => $this->truncateToLength($this->cleanString($question['opcion_b'] ?? ''), 255),
                'opcion_c' => $this->truncateToLength($this->cleanString($question['opcion_c'] ?? ''), 255),
                'opcion_d' => $this->truncateToLength($this->cleanString($question['opcion_d'] ?? ''), 255),
                'respuesta_correcta' => $correctAnswer,
                'dificultad' => max(1, min(5, (int) ($question['dificultad'] ?? 1))),
            ];
        }

        if (count($normalizedQuestions) !== 5) {
            throw new \RuntimeException('La IA no devolvio exactamente 5 preguntas validas.');
        }

        return [
            'summary_title' => $summaryTitle,
            'summary_content' => $summaryContent,
            'questions' => $normalizedQuestions,
        ];
    }

    private function cleanString(mixed $value): string
    {
        if (!is_scalar($value)) {
            return '';
        }

        $string = trim((string) $value);

        return preg_replace('/[ \t]+/u', ' ', $string) ?? $string;
    }

    private function truncateToLength(string $value, int $maxLength): string
    {
        $length = iconv_strlen($value, 'UTF-8');

        if ($length === false || $length <= $maxLength) {
            return $value;
        }

        return rtrim(iconv_substr($value, 0, $maxLength, 'UTF-8') ?: $value);
    }

    private function stripCodeFence(string $value): string
    {
        $trimmedValue = trim($value);

        if (!str_starts_with($trimmedValue, '```')) {
            return $trimmedValue;
        }

        $trimmedValue = preg_replace('/^```(?:json)?\s*/', '', $trimmedValue) ?? $trimmedValue;
        $trimmedValue = preg_replace('/\s*```$/', '', $trimmedValue) ?? $trimmedValue;

        return trim($trimmedValue);
    }
}
