<?php

namespace App\Controller;

use App\Entity\ContenidoExtraido;
use App\Entity\Documento;
use App\Entity\Usuario;
use App\Form\DocumentoType;
use App\Repository\DocumentoRepository;
use App\Service\PdfTextExtractor;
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
}
