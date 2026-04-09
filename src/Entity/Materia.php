<?php

namespace App\Entity;

use App\Repository\MateriaRepository;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Validator\Constraints as Assert;

#[ORM\Entity(repositoryClass: MateriaRepository::class)]
#[ORM\Table(name: 'materia')]
class Materia
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column(name: 'id_materia')]
    private ?int $id = null;

    #[Assert\NotBlank(message: 'El nombre de la materia es obligatorio.')]
    #[Assert\Length(
        min: 3,
        max: 120,
        minMessage: 'El nombre de la materia debe tener al menos {{ limit }} caracteres.',
        maxMessage: 'El nombre de la materia no puede superar los {{ limit }} caracteres.'
    )]
    #[ORM\Column(length: 120)]
    private ?string $nombre = null;

    #[Assert\Length(
        max: 5000,
        maxMessage: 'La descripción de la materia no puede superar los {{ limit }} caracteres.'
    )]
    #[ORM\Column(type: Types::TEXT, nullable: true)]
    private ?string $descripcion = null;

    /**
     * @var Collection<int, Tema>
     */
    #[ORM\OneToMany(mappedBy: 'materia', targetEntity: Tema::class, cascade: ['persist'])]
    private Collection $temas;

    public function __construct()
    {
        $this->temas = new ArrayCollection();
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getNombre(): ?string
    {
        return $this->nombre;
    }

    public function setNombre(string $nombre): static
    {
        $this->nombre = $nombre;

        return $this;
    }

    public function getDescripcion(): ?string
    {
        return $this->descripcion;
    }

    public function setDescripcion(?string $descripcion): static
    {
        $this->descripcion = $descripcion;

        return $this;
    }

    /**
     * @return Collection<int, Tema>
     */
    public function getTemas(): Collection
    {
        return $this->temas;
    }

    public function addTema(Tema $tema): static
    {
        if (!$this->temas->contains($tema)) {
            $this->temas->add($tema);
            $tema->setMateria($this);
        }

        return $this;
    }

    public function removeTema(Tema $tema): static
    {
        if ($this->temas->removeElement($tema) && $tema->getMateria() === $this) {
            $tema->setMateria(null);
        }

        return $this;
    }

    public function __toString(): string
    {
        return $this->nombre ?? 'Materia';
    }
}
