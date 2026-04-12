<?php
namespace App\Controller;

use App\Entity\Usuario;
use App\Repository\MateriaRepository;
use App\Repository\TemaRepository;
use App\Repository\DocumentoRepository;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class HomeController extends AbstractController
{
    #[Route('/', name: 'app_home', methods: ['GET'])]
    public function index(
        MateriaRepository $materiaRepo,
        TemaRepository $temaRepo,
        DocumentoRepository $documentoRepo,
    ): Response {
        $user = $this->getUser();

        if (!$user instanceof Usuario) {
            return $this->render('home/landing.html.twig');
        }

        return $this->render('home/dashboard.html.twig', [
            'totalMaterias'   => $materiaRepo->count(['usuario' => $user]),
            'totalTemas'      => $temaRepo->count(['usuario' => $user]),
            'totalDocumentos' => $documentoRepo->count(['usuario' => $user]),
            'ultimasMaterias' => $materiaRepo->findBy(
                ['usuario' => $user],
                ['id' => 'DESC'],
                4
            ),
        ]);
    }
}
