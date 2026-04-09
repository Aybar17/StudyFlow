<?php

namespace App\Entity;

use App\Repository\TemaRepository;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Validator\Constraints as Assert;

#[ORM\Entity(repositoryClass: TemaRepository::class)]
#[ORM\Table(
    name: 'tema',
    uniqueConstraints: [new ORM\UniqueConstraint(name: 'uniq_tema_materia_numero', columns: ['id_materia', 'numero_tema'])],
    indexes: [new ORM\Index(name: 'idx_tema_materia', columns: ['id_materia'])]
)]
class Tema
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column(name: 'id_tema')]
    private ?int $id = null;

    #[Assert\NotBlank(message: 'El título del tema es obligatorio.')]
    #[Assert\Length(
        min: 3,
        max: 150,
        minMessage: 'El título del tema debe tener al menos {{ limit }} caracteres.',
        maxMessage: 'El título del tema no puede superar los {{ limit }} caracteres.'
    )]
    #[ORM\Column(length: 150)]
    private ?string $titulo = null;

    #[Assert\Length(
        max: 5000,
        maxMessage: 'La descripción del tema no puede superar los {{ limit }} caracteres.'
    )]
    #[ORM\Column(type: Types::TEXT, nullable: true)]
    private ?string $descripcion = null;

    #[Assert\NotNull(message: 'El número de tema es obligatorio.')]
    #[Assert\Positive(message: 'El número de tema debe ser un valor positivo.')]
    #[ORM\Column(name: 'numero_tema')]
    private ?int $numeroTema = null;

    #[Assert\NotNull(message: 'Debes seleccionar una materia.')]
    #[ORM\ManyToOne(inversedBy: 'temas')]
    #[ORM\JoinColumn(name: 'id_materia', referencedColumnName: 'id_materia', nullable: false, onDelete: 'CASCADE')]
    private ?Materia $materia = null;

    /**
     * @var Collection<int, Documento>
     */
    #[ORM\OneToMany(mappedBy: 'tema', targetEntity: Documento::class, cascade: ['persist'])]
    private Collection $documentos;

    public function __construct()
    {
        $this->documentos = new ArrayCollection();
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getTitulo(): ?string
    {
        return $this->titulo;
    }

    public function setTitulo(string $titulo): static
    {
        $this->titulo = $titulo;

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

    public function getNumeroTema(): ?int
    {
        return $this->numeroTema;
    }

    public function setNumeroTema(int $numeroTema): static
    {
        $this->numeroTema = $numeroTema;

        return $this;
    }

    public function getMateria(): ?Materia
    {
        return $this->materia;
    }

    public function setMateria(?Materia $materia): static
    {
        $this->materia = $materia;

        return $this;
    }

    /**
     * @return Collection<int, Documento>
     */
    public function getDocumentos(): Collection
    {
        return $this->documentos;
    }

    public function addDocumento(Documento $documento): static
    {
        if (!$this->documentos->contains($documento)) {
            $this->documentos->add($documento);
            $documento->setTema($this);
        }

        return $this;
    }

    public function removeDocumento(Documento $documento): static
    {
        if ($this->documentos->removeElement($documento) && $documento->getTema() === $this) {
            $documento->setTema(null);
        }

        return $this;
    }

    public function __toString(): string
    {
        $numero = $this->numeroTema !== null ? sprintf('Tema %d', $this->numeroTema) : 'Tema';
        $materia = $this->materia?->getNombre();

        return $materia ? sprintf('%s - %s: %s', $materia, $numero, $this->titulo ?? '') : sprintf('%s: %s', $numero, $this->titulo ?? '');
    }
}
