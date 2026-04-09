<?php

namespace App\Entity;

use App\Repository\ResumenRepository;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity(repositoryClass: ResumenRepository::class)]
#[ORM\Table(
    name: 'resumen',
    indexes: [new ORM\Index(name: 'idx_resumen_documento', columns: ['id_documento'])]
)]
class Resumen
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column(name: 'id_resumen')]
    private ?int $id = null;

    #[ORM\Column(length: 255)]
    private ?string $titulo = null;

    #[ORM\Column(type: Types::TEXT)]
    private ?string $contenido = null;

    #[ORM\Column(name: 'fecha_generacion', type: Types::DATETIME_IMMUTABLE)]
    private ?\DateTimeImmutable $fechaGeneracion = null;

    #[ORM\Column(name: 'tipo_resumen', length: 50)]
    private ?string $tipoResumen = null;

    #[ORM\ManyToOne(inversedBy: 'resumenes')]
    #[ORM\JoinColumn(name: 'id_documento', referencedColumnName: 'id_documento', nullable: false, onDelete: 'CASCADE')]
    private ?Documento $documento = null;

    public function __construct()
    {
        $this->fechaGeneracion = new \DateTimeImmutable();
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

    public function getContenido(): ?string
    {
        return $this->contenido;
    }

    public function setContenido(string $contenido): static
    {
        $this->contenido = $contenido;

        return $this;
    }

    public function getFechaGeneracion(): ?\DateTimeImmutable
    {
        return $this->fechaGeneracion;
    }

    public function setFechaGeneracion(\DateTimeImmutable $fechaGeneracion): static
    {
        $this->fechaGeneracion = $fechaGeneracion;

        return $this;
    }

    public function getTipoResumen(): ?string
    {
        return $this->tipoResumen;
    }

    public function setTipoResumen(string $tipoResumen): static
    {
        $this->tipoResumen = $tipoResumen;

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
