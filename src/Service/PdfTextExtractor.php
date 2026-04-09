<?php

namespace App\Service;

use Symfony\Component\Process\Process;

class PdfTextExtractor
{
    public function extractFromFile(string $pdfPath): string
    {
        $process = new Process([
            'pdftotext',
            '-layout',
            '-enc',
            'UTF-8',
            '-q',
            $pdfPath,
            '-',
        ]);
        $process->setTimeout(30);
        $process->run();

        if (!$process->isSuccessful()) {
            throw new \RuntimeException('No se pudo extraer el texto del PDF.');
        }

        $output = $process->getOutput();
        $normalizedOutput = preg_replace("/\R{3,}/u", "\n\n", $output) ?? $output;

        return trim($normalizedOutput);
    }
}
