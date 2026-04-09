<?php

namespace App\Controller;

use App\Entity\Materia;
use App\Form\MateriaType;
use App\Repository\MateriaRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/materias')]
final class MateriaController extends AbstractController
{
    #[Route('', name: 'app_materia_index', methods: ['GET'])]
    public function index(MateriaRepository $materiaRepository): Response
    {
        return $this->render('materia/index.html.twig', [
            'materias' => $materiaRepository->findBy([], ['nombre' => 'ASC']),
        ]);
    }

    #[Route('/new', name: 'app_materia_new', methods: ['GET', 'POST'])]
    public function new(Request $request, EntityManagerInterface $entityManager): Response
    {
        $materia = new Materia();
        $form = $this->createForm(MateriaType::class, $materia);
        $form->handleRequest($request);

        if ($form->isSubmitted() && $form->isValid()) {
            $entityManager->persist($materia);
            $entityManager->flush();

            $this->addFlash('success', 'Materia creada correctamente.');

            return $this->redirectToRoute('app_materia_index');
        }

        return $this->render('materia/new.html.twig', [
            'materia' => $materia,
            'form' => $form,
        ]);
    }

    #[Route('/{id}', name: 'app_materia_show', methods: ['GET'])]
    public function show(Materia $materia): Response
    {
        return $this->render('materia/show.html.twig', [
            'materia' => $materia,
        ]);
    }

    #[Route('/{id}/edit', name: 'app_materia_edit', methods: ['GET', 'POST'])]
    public function edit(Request $request, Materia $materia, EntityManagerInterface $entityManager): Response
    {
        $form = $this->createForm(MateriaType::class, $materia);
        $form->handleRequest($request);

        if ($form->isSubmitted() && $form->isValid()) {
            $entityManager->flush();

            $this->addFlash('success', 'Materia actualizada correctamente.');

            return $this->redirectToRoute('app_materia_index');
        }

        return $this->render('materia/edit.html.twig', [
            'materia' => $materia,
            'form' => $form,
        ]);
    }

    #[Route('/{id}', name: 'app_materia_delete', methods: ['POST'])]
    public function delete(Request $request, Materia $materia, EntityManagerInterface $entityManager): Response
    {
        if ($this->isCsrfTokenValid('delete_materia_'.$materia->getId(), (string) $request->request->get('_token'))) {
            $entityManager->remove($materia);
            $entityManager->flush();

            $this->addFlash('success', 'Materia eliminada correctamente.');
        }

        return $this->redirectToRoute('app_materia_index');
    }
}
