<?php

namespace App\Controller;

use App\Entity\ContenidoExtraido;
use App\Entity\Documento;
use App\Entity\Pregunta;
use App\Entity\RespuestaUsuario;
use App\Entity\Resumen;
use App\Entity\Usuario;
use App\Form\DocumentoType;
use App\Repository\DocumentoRepository;
use App\Service\PdfTextExtractor;
use App\Service\StudyMaterialGenerator;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\Form\FormError;
use Symfony\Component\HttpFoundation\File\Exception\FileException;
use Symfony\Component\HttpFoundation\File\UploadedFile;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\String\Slugger\SluggerInterface;

#[Route('/documentos')]
final class DocumentoController extends AbstractController
{
    public function __construct(
        #[Autowire('%app.document_upload_dir%')]
        private readonly string $uploadDir,
        #[Autowire('%app.document_upload_public_path%')]
        private readonly string $uploadPublicPath,
        private readonly PdfTextExtractor $pdfTextExtractor,
        private readonly StudyMaterialGenerator $studyMaterialGenerator,
    ) {
    }

    #[Route('', name: 'app_documento_index', methods: ['GET'])]
    public function index(DocumentoRepository $documentoRepository): Response
    {
        return $this->render('documento/index.html.twig', [
            'documentos' => $documentoRepository->findBy([], ['fechaSubida' => 'DESC']),
        ]);
    }

    #[Route('/new', name: 'app_documento_new', methods: ['GET', 'POST'])]
    public function new(Request $request, EntityManagerInterface $entityManager, SluggerInterface $slugger): Response
    {
        $usuario = $this->getUser();

        if (!$usuario instanceof Usuario) {
            throw $this->createAccessDeniedException('Debes iniciar sesión para crear documentos.');
        }

        $documento = new Documento();
        $documento->setUsuario($usuario);
        $form = $this->createForm(DocumentoType::class, $documento, [
            'require_file' => true,
        ]);
        $form->handleRequest($request);

        if ($form->isSubmitted() && $form->isValid()) {
            $archivo = $form->get('archivo')->getData();

            try {
                $this->storeUploadedPdf($documento, $archivo, $slugger);
            } catch (\RuntimeException|FileException $exception) {
                $form->get('archivo')->addError(new FormError($exception->getMessage()));
            }

            if ($form->isValid()) {
                $entityManager->persist($documento);
                $entityManager->flush();

                $this->addFlash('success', 'Documento creado correctamente.');

                return $this->redirectToRoute('app_documento_index');
            }
        }

        return $this->render('documento/new.html.twig', [
            'documento' => $documento,
            'form' => $form,
        ]);
    }

    #[Route('/{id}', name: 'app_documento_show', methods: ['GET'])]
    public function show(Documento $documento): Response
    {
        $practiceStats = $this->buildPracticeStats($documento);
        $questionAnswerKeys = $this->buildQuestionAnswerKeys($documento);
        $pdfAssetPath = $documento->getRutaArchivo() !== null
            ? ltrim($documento->getRutaArchivo(), '/')
            : null;
        $pdfExists = $documento->getRutaArchivo() !== null
            && (($absolutePath = $this->resolveAbsoluteUploadPath($documento->getRutaArchivo())) !== null)
            && is_file($absolutePath);

        return $this->render('documento/show.html.twig', [
            'documento' => $documento,
            'pdfAssetPath' => $pdfAssetPath,
            'pdfExists' => $pdfExists,
            'aiAvailable' => $this->studyMaterialGenerator->isConfigured(),
            'aiProviderLabel' => $this->studyMaterialGenerator->getProviderLabel(),
            'aiModelName' => $this->studyMaterialGenerator->getModelName(),
            'aiUnavailableMessage' => $this->studyMaterialGenerator->getUnavailableMessage(),
            'practiceStats' => $practiceStats,
            'questionAnswerKeys' => $questionAnswerKeys,
        ]);
    }

    #[Route('/{id}/edit', name: 'app_documento_edit', methods: ['GET', 'POST'])]
    public function edit(Request $request, Documento $documento, EntityManagerInterface $entityManager, SluggerInterface $slugger): Response
    {
        if (!$this->getUser() instanceof Usuario) {
            throw $this->createAccessDeniedException('Debes iniciar sesión para editar documentos.');
        }

        $form = $this->createForm(DocumentoType::class, $documento, [
            'require_file' => false,
        ]);
        $form->handleRequest($request);

        if ($form->isSubmitted() && $form->isValid()) {
            $archivo = $form->get('archivo')->getData();

            try {
                $this->storeUploadedPdf($documento, $archivo, $slugger);
            } catch (\RuntimeException|FileException $exception) {
                $form->get('archivo')->addError(new FormError($exception->getMessage()));
            }

            if ($form->isValid()) {
                $entityManager->flush();

                $this->addFlash('success', 'Documento actualizado correctamente.');

                return $this->redirectToRoute('app_documento_index');
            }
        }

        return $this->render('documento/edit.html.twig', [
            'documento' => $documento,
            'form' => $form,
        ]);
    }

    #[Route('/{id}', name: 'app_documento_delete', methods: ['POST'])]
    public function delete(Request $request, Documento $documento, EntityManagerInterface $entityManager): Response
    {
        if ($this->isCsrfTokenValid('delete_documento_'.$documento->getId(), (string) $request->request->get('_token'))) {
            $pdfAbsolutePath = $this->resolveAbsoluteUploadPath($documento->getRutaArchivo());

            $entityManager->remove($documento);
            $entityManager->flush();

            if ($pdfAbsolutePath !== null && is_file($pdfAbsolutePath)) {
                @unlink($pdfAbsolutePath);
            }

            $this->addFlash('success', 'Documento eliminado correctamente.');
        }

        return $this->redirectToRoute('app_documento_index');
    }

    #[Route('/{id}/generar-ia', name: 'app_documento_generate_ai', methods: ['POST'])]
    public function generateAi(Request $request, Documento $documento, EntityManagerInterface $entityManager): Response
    {
        if (!$this->getUser() instanceof Usuario) {
            throw $this->createAccessDeniedException('Debes iniciar sesión para generar contenido con IA.');
        }

        if (!$this->isCsrfTokenValid('generate_ai_documento_'.$documento->getId(), (string) $request->request->get('_token'))) {
            $this->addFlash('error', 'La solicitud para generar material con IA no es válida. Recarga la página e inténtalo de nuevo.');

            return $this->redirectToRoute('app_documento_show', ['id' => $documento->getId()]);
        }

        $textoExtraido = $documento->getContenidoExtraido()?->getTextoExtraido();

        if ($textoExtraido === null || trim($textoExtraido) === '') {
            $this->addFlash('warning', 'Este documento no tiene texto extraído suficiente para generar resúmenes o preguntas.');

            return $this->redirectToRoute('app_documento_show', ['id' => $documento->getId()]);
        }

        try {
            $material = $this->studyMaterialGenerator->generateStudyMaterial(
                $textoExtraido,
                $documento->getNombreOriginal() ?? 'Documento',
                $documento->getTema()?->getTitulo(),
                $documento->getTema()?->getMateria()?->getNombre(),
            );

            $this->removeExistingAiMaterial($documento, $entityManager);

            $resumen = (new Resumen())
                ->setDocumento($documento)
                ->setTitulo($material['summary_title'])
                ->setContenido($material['summary_content'])
                ->setTipoResumen('ia')
                ->setFechaGeneracion(new \DateTimeImmutable());
            $documento->addResumen($resumen);
            $entityManager->persist($resumen);

            foreach ($material['questions'] as $generatedQuestion) {
                $pregunta = (new Pregunta())
                    ->setDocumento($documento)
                    ->setEnunciado($generatedQuestion['enunciado'])
                    ->setTipo('multiple_choice_ai')
                    ->setOpcionA($generatedQuestion['opcion_a'])
                    ->setOpcionB($generatedQuestion['opcion_b'])
                    ->setOpcionC($generatedQuestion['opcion_c'])
                    ->setOpcionD($generatedQuestion['opcion_d'])
                    ->setRespuestaCorrecta($generatedQuestion['respuesta_correcta'])
                    ->setDificultad($generatedQuestion['dificultad']);
                $documento->addPregunta($pregunta);
                $entityManager->persist($pregunta);
            }

            $entityManager->flush();

            $this->addFlash(
                'success',
                sprintf(
                    'Se ha generado un resumen y 5 preguntas usando %s (%s).',
                    $this->studyMaterialGenerator->getProviderLabel(),
                    $this->studyMaterialGenerator->getModelName()
                )
            );
        } catch (\RuntimeException $exception) {
            $this->addFlash('error', $exception->getMessage());
        }

        return $this->redirectToRoute('app_documento_show', ['id' => $documento->getId()]);
    }

    #[Route('/{id}/practicar', name: 'app_documento_practice', methods: ['GET', 'POST'])]
    public function practice(Request $request, Documento $documento, EntityManagerInterface $entityManager): Response
    {
        $usuario = $this->getUser();

        if (!$usuario instanceof Usuario) {
            throw $this->createAccessDeniedException('Debes iniciar sesión para responder preguntas.');
        }

        if ($documento->getPreguntas()->isEmpty()) {
            $this->addFlash('warning', 'Este documento todavía no tiene preguntas para practicar.');

            return $this->redirectToRoute('app_documento_show', ['id' => $documento->getId()]);
        }

        if ($request->isMethod('POST')) {
            if (!$this->isCsrfTokenValid('practice_documento_'.$documento->getId(), (string) $request->request->get('_token'))) {
                $this->addFlash('error', 'La entrega del ejercicio no es válida. Recarga la página e inténtalo de nuevo.');

                return $this->redirectToRoute('app_documento_practice', ['id' => $documento->getId()]);
            }

            $submittedAnswers = $request->request->all('respuestas');
            $answeredCount = 0;
            $correctCount = 0;

            foreach ($documento->getPreguntas() as $pregunta) {
                $selectedAnswer = strtoupper(trim((string) ($submittedAnswers[$pregunta->getId()] ?? '')));
                $existingResponse = $this->findUserResponseForQuestion($pregunta, $usuario);

                if (!in_array($selectedAnswer, ['A', 'B', 'C', 'D'], true)) {
                    if ($existingResponse instanceof RespuestaUsuario) {
                        $entityManager->remove($existingResponse);
                    }

                    continue;
                }

                $correctAnswerLetter = $this->resolveCorrectAnswerLetter($pregunta);
                $isCorrect = $correctAnswerLetter !== null && $correctAnswerLetter === $selectedAnswer;
                $feedback = $isCorrect
                    ? 'Respuesta correcta.'
                    : sprintf(
                        'Respuesta incorrecta. La correcta es %s: %s',
                        $correctAnswerLetter ?? strtoupper((string) $pregunta->getRespuestaCorrecta()),
                        $correctAnswerLetter !== null
                            ? $this->resolveOptionText($pregunta, $correctAnswerLetter)
                            : (string) $pregunta->getRespuestaCorrecta()
                    );
                ++$answeredCount;

                if ($isCorrect) {
                    ++$correctCount;
                }

                $response = $existingResponse ?? (new RespuestaUsuario())
                    ->setUsuario($usuario)
                    ->setPregunta($pregunta);

                $response
                    ->setRespuestaUsuario($selectedAnswer)
                    ->setEsCorrecta($isCorrect)
                    ->setPuntuacion($isCorrect ? 1.0 : 0.0)
                    ->setFeedback($feedback)
                    ->setFechaRespuesta(new \DateTimeImmutable());

                if ($existingResponse === null) {
                    $entityManager->persist($response);
                }
            }

            $entityManager->flush();
            $this->addFlash(
                'success',
                sprintf(
                    'Respuestas guardadas. Has acertado %d de %d preguntas.',
                    $correctCount,
                    $answeredCount
                )
            );

            return $this->redirectToRoute('app_documento_practice', ['id' => $documento->getId()]);
        }

        return $this->render('documento/practice.html.twig', [
            'documento' => $documento,
            'questionStates' => $this->buildQuestionStates($documento, $usuario),
            'practiceStats' => $this->buildPracticeStats($documento),
            'questionAnswerKeys' => $this->buildQuestionAnswerKeys($documento),
        ]);
    }

    private function storeUploadedPdf(Documento $documento, ?UploadedFile $archivo, SluggerInterface $slugger): void
    {
        if (!$archivo instanceof UploadedFile) {
            return;
        }

        if (!is_dir($this->uploadDir)) {
            mkdir($this->uploadDir, 0775, true);
        }

        $previousAbsolutePath = $this->resolveAbsoluteUploadPath($documento->getRutaArchivo());

        $originalFilename = pathinfo($archivo->getClientOriginalName(), PATHINFO_FILENAME);
        $safeFilename = (string) $slugger->slug($originalFilename ?: 'documento');
        $extension = $archivo->guessExtension() ?: 'pdf';
        $storedFilename = sprintf('%s-%s.%s', $safeFilename, bin2hex(random_bytes(6)), $extension);
        $storedAbsolutePath = rtrim($this->uploadDir, '/').'/'.$storedFilename;

        try {
            $archivo->move($this->uploadDir, $storedFilename);
        } catch (FileException $exception) {
            throw new FileException('No se pudo subir el PDF. Inténtalo de nuevo.', 0, $exception);
        }

        try {
            $textoExtraido = $this->pdfTextExtractor->extractFromFile($storedAbsolutePath);
        } catch (\RuntimeException $exception) {
            if (is_file($storedAbsolutePath)) {
                @unlink($storedAbsolutePath);
            }

            throw new \RuntimeException('No se pudo extraer texto del PDF subido. Asegúrate de que el archivo no esté dañado.');
        }

        $documento
            ->setNombreOriginal($archivo->getClientOriginalName())
            ->setNombreGuardado($storedFilename)
            ->setRutaArchivo(rtrim($this->uploadPublicPath, '/').'/'.$storedFilename)
            ->setFechaSubida(new \DateTimeImmutable());

        $contenidoExtraido = $documento->getContenidoExtraido() ?? new ContenidoExtraido();
        $contenidoExtraido
            ->setDocumento($documento)
            ->setTextoExtraido($textoExtraido)
            ->setFechaExtraccion(new \DateTimeImmutable());
        $documento->setContenidoExtraido($contenidoExtraido);

        if ($previousAbsolutePath !== null && is_file($previousAbsolutePath)) {
            @unlink($previousAbsolutePath);
        }
    }

    private function resolveAbsoluteUploadPath(?string $publicPath): ?string
    {
        if ($publicPath === null) {
            return null;
        }

        $fileName = basename($publicPath);

        if ($fileName === '' || $fileName === '.' || $fileName === '..') {
            return null;
        }

        return rtrim($this->uploadDir, '/').'/'.$fileName;
    }

    private function removeExistingAiMaterial(Documento $documento, EntityManagerInterface $entityManager): void
    {
        foreach ($documento->getResumenes()->toArray() as $resumen) {
            if ($resumen instanceof Resumen && $resumen->getTipoResumen() === 'ia') {
                $documento->removeResumen($resumen);
                $entityManager->remove($resumen);
            }
        }

        foreach ($documento->getPreguntas()->toArray() as $pregunta) {
            if ($pregunta instanceof Pregunta && $pregunta->getTipo() === 'multiple_choice_ai') {
                $documento->removePregunta($pregunta);
                $entityManager->remove($pregunta);
            }
        }
    }

    /**
     * @return array{answered: int, correct: int, total: int}
     */
    private function buildPracticeStats(Documento $documento): array
    {
        $usuario = $this->getUser();
        $answered = 0;
        $correct = 0;

        if (!$usuario instanceof Usuario) {
            return [
                'answered' => 0,
                'correct' => 0,
                'total' => $documento->getPreguntas()->count(),
            ];
        }

        foreach ($documento->getPreguntas() as $pregunta) {
            $response = $this->findUserResponseForQuestion($pregunta, $usuario);

            if ($response instanceof RespuestaUsuario) {
                ++$answered;

                if ($response->isEsCorrecta() === true) {
                    ++$correct;
                }
            }
        }

        return [
            'answered' => $answered,
            'correct' => $correct,
            'total' => $documento->getPreguntas()->count(),
        ];
    }

    /**
     * @return array<int, array{
     *     selected: string,
     *     isCorrect: ?bool,
     *     feedback: ?string,
     *     answeredAt: ?\DateTimeImmutable
     * }>
     */
    private function buildQuestionStates(Documento $documento, Usuario $usuario): array
    {
        $states = [];

        foreach ($documento->getPreguntas() as $pregunta) {
            $response = $this->findUserResponseForQuestion($pregunta, $usuario);

            if (!$response instanceof RespuestaUsuario) {
                continue;
            }

            $states[$pregunta->getId()] = [
                'selected' => strtoupper((string) $response->getRespuestaUsuario()),
                'isCorrect' => $response->isEsCorrecta(),
                'feedback' => $response->getFeedback(),
                'answeredAt' => $response->getFechaRespuesta(),
            ];
        }

        return $states;
    }

    private function findUserResponseForQuestion(Pregunta $pregunta, Usuario $usuario): ?RespuestaUsuario
    {
        foreach ($pregunta->getRespuestasUsuario() as $response) {
            if ($response->getUsuario()?->getId() === $usuario->getId()) {
                return $response;
            }
        }

        return null;
    }

    private function resolveOptionText(Pregunta $pregunta, string $letter): string
    {
        return match ($letter) {
            'A' => (string) $pregunta->getOpcionA(),
            'B' => (string) $pregunta->getOpcionB(),
            'C' => (string) $pregunta->getOpcionC(),
            'D' => (string) $pregunta->getOpcionD(),
            default => '',
        };
    }

    /**
     * @return array<int, string|null>
     */
    private function buildQuestionAnswerKeys(Documento $documento): array
    {
        $answerKeys = [];

        foreach ($documento->getPreguntas() as $pregunta) {
            $answerKeys[$pregunta->getId()] = $this->resolveCorrectAnswerLetter($pregunta);
        }

        return $answerKeys;
    }

    private function resolveCorrectAnswerLetter(Pregunta $pregunta): ?string
    {
        $storedAnswer = strtoupper(trim((string) $pregunta->getRespuestaCorrecta()));

        if (in_array($storedAnswer, ['A', 'B', 'C', 'D'], true)) {
            return $storedAnswer;
        }

        foreach (['A', 'B', 'C', 'D'] as $letter) {
            if (mb_strtolower($this->resolveOptionText($pregunta, $letter)) === mb_strtolower((string) $pregunta->getRespuestaCorrecta())) {
                return $letter;
            }
        }

        return null;
    }
}
