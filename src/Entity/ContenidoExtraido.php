<?php

namespace App\Entity;

use App\Repository\ContenidoExtraidoRepository;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity(repositoryClass: ContenidoExtraidoRepository::class)]
#[ORM\Table(
    name: 'contenido_extraido',
    uniqueConstraints: [new ORM\UniqueConstraint(name: 'uniq_contenido_documento', columns: ['id_documento'])]
)]
class ContenidoExtraido
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column(name: 'id_contenido')]
    private ?int $id = null;

    #[ORM\Column(name: 'texto_extraido', type: Types::TEXT)]
    private ?string $textoExtraido = null;

    #[ORM\Column(name: 'fecha_extraccion', type: Types::DATETIME_IMMUTABLE)]
    private ?\DateTimeImmutable $fechaExtraccion = null;

    #[ORM\OneToOne(inversedBy: 'contenidoExtraido')]
    #[ORM\JoinColumn(name: 'id_documento', referencedColumnName: 'id_documento', nullable: false, onDelete: 'CASCADE')]
    private ?Documento $documento = null;

    public function __construct()
    {
        $this->fechaExtraccion = new \DateTimeImmutable();
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getTextoExtraido(): ?string
    {
        return $this->textoExtraido;
    }

    public function setTextoExtraido(string $textoExtraido): static
    {
        $this->textoExtraido = $textoExtraido;

        return $this;
    }

    public function getFechaExtraccion(): ?\DateTimeImmutable
    {
        return $this->fechaExtraccion;
    }

    public function setFechaExtraccion(\DateTimeImmutable $fechaExtraccion): static
    {
        $this->fechaExtraccion = $fechaExtraccion;

        return $this;
    }

    public function getDocumento(): ?Documento
    {
        return $this->documento;
    }

    public function setDocumento(?Documento $documento): static
    {
        $this->documento = $documento;

        return $this;
    }
}
