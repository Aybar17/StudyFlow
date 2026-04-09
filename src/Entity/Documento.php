<?php

namespace App\Entity;

use App\Repository\DocumentoRepository;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Validator\Constraints as Assert;

#[ORM\Entity(repositoryClass: DocumentoRepository::class)]
#[ORM\Table(
    name: 'documento',
    indexes: [
        new ORM\Index(name: 'idx_documento_usuario', columns: ['id_usuario']),
        new ORM\Index(name: 'idx_documento_tema', columns: ['id_tema']),
    ]
)]
class Documento
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column(name: 'id_documento')]
    private ?int $id = null;

    #[ORM\Column(name: 'nombre_original', length: 255)]
    private ?string $nombreOriginal = null;

    #[ORM\Column(name: 'nombre_guardado', length: 255, unique: true)]
    private ?string $nombreGuardado = null;

    #[ORM\Column(name: 'ruta_archivo', length: 500)]
    private ?string $rutaArchivo = null;

    #[ORM\Column(name: 'fecha_subida', type: Types::DATETIME_IMMUTABLE)]
    private ?\DateTimeImmutable $fechaSubida = null;

    #[Assert\NotBlank(message: 'El estado de procesamiento es obligatorio.')]
    #[Assert\Length(
        min: 3,
        max: 50,
        minMessage: 'El estado de procesamiento debe tener al menos {{ limit }} caracteres.',
        maxMessage: 'El estado de procesamiento no puede superar los {{ limit }} caracteres.'
    )]
    #[ORM\Column(name: 'estado_procesamiento', length: 50)]
    private ?string $estadoProcesamiento = null;

    #[Assert\NotNull(message: 'Debes seleccionar un usuario.')]
    #[ORM\ManyToOne(inversedBy: 'documentos')]
    #[ORM\JoinColumn(name: 'id_usuario', referencedColumnName: 'id_usuario', nullable: false, onDelete: 'CASCADE')]
    private ?Usuario $usuario = null;

    #[Assert\NotNull(message: 'Debes seleccionar un tema.')]
    #[ORM\ManyToOne(inversedBy: 'documentos')]
    #[ORM\JoinColumn(name: 'id_tema', referencedColumnName: 'id_tema', nullable: false, onDelete: 'CASCADE')]
    private ?Tema $tema = null;

    /**
     * @var Collection<int, Resumen>
     */
    #[ORM\OneToMany(mappedBy: 'documento', targetEntity: Resumen::class, cascade: ['persist', 'remove'], orphanRemoval: true)]
    private Collection $resumenes;

    #[ORM\OneToOne(mappedBy: 'documento', targetEntity: ContenidoExtraido::class, cascade: ['persist', 'remove'], orphanRemoval: true)]
    private ?ContenidoExtraido $contenidoExtraido = null;

    /**
     * @var Collection<int, Pregunta>
     */
    #[ORM\OneToMany(mappedBy: 'documento', targetEntity: Pregunta::class, cascade: ['persist', 'remove'], orphanRemoval: true)]
    private Collection $preguntas;

    public function __construct()
    {
        $this->resumenes = new ArrayCollection();
        $this->preguntas = new ArrayCollection();
        $this->fechaSubida = new \DateTimeImmutable();
        $this->estadoProcesamiento = 'pendiente';
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getNombreOriginal(): ?string
    {
        return $this->nombreOriginal;
    }

    public function setNombreOriginal(string $nombreOriginal): static
    {
        $this->nombreOriginal = $nombreOriginal;

        return $this;
    }

    public function getNombreGuardado(): ?string
    {
        return $this->nombreGuardado;
    }

    public function setNombreGuardado(string $nombreGuardado): static
    {
        $this->nombreGuardado = $nombreGuardado;

        return $this;
    }

    public function getRutaArchivo(): ?string
    {
        return $this->rutaArchivo;
    }

    public function setRutaArchivo(string $rutaArchivo): static
    {
        $this->rutaArchivo = $rutaArchivo;

        return $this;
    }

    public function getFechaSubida(): ?\DateTimeImmutable
    {
        return $this->fechaSubida;
    }

    public function setFechaSubida(\DateTimeImmutable $fechaSubida): static
    {
        $this->fechaSubida = $fechaSubida;

        return $this;
    }

    public function getEstadoProcesamiento(): ?string
    {
        return $this->estadoProcesamiento;
    }

    public function setEstadoProcesamiento(string $estadoProcesamiento): static
    {
        $this->estadoProcesamiento = $estadoProcesamiento;

        return $this;
    }

    public function getUsuario(): ?Usuario
    {
        return $this->usuario;
    }

    public function setUsuario(?Usuario $usuario): static
    {
        $this->usuario = $usuario;

        return $this;
    }

    public function getTema(): ?Tema
    {
        return $this->tema;
    }

    public function setTema(?Tema $tema): static
    {
        $this->tema = $tema;

        return $this;
    }

    /**
     * @return Collection<int, Resumen>
     */
    public function getResumenes(): Collection
    {
        return $this->resumenes;
    }

    public function addResumen(Resumen $resumen): static
    {
        if (!$this->resumenes->contains($resumen)) {
            $this->resumenes->add($resumen);
            $resumen->setDocumento($this);
        }

        return $this;
    }

    public function removeResumen(Resumen $resumen): static
    {
        if ($this->resumenes->removeElement($resumen) && $resumen->getDocumento() === $this) {
            $resumen->setDocumento(null);
        }

        return $this;
    }

    public function getContenidoExtraido(): ?ContenidoExtraido
    {
        return $this->contenidoExtraido;
    }

    public function setContenidoExtraido(?ContenidoExtraido $contenidoExtraido): static
    {
        if ($contenidoExtraido === null && $this->contenidoExtraido !== null) {
            $this->contenidoExtraido->setDocumento(null);
        }

        if ($contenidoExtraido !== null && $contenidoExtraido->getDocumento() !== $this) {
            $contenidoExtraido->setDocumento($this);
        }

        $this->contenidoExtraido = $contenidoExtraido;

        return $this;
    }

    /**
     * @return Collection<int, Pregunta>
     */
    public function getPreguntas(): Collection
    {
        return $this->preguntas;
    }

    public function addPregunta(Pregunta $pregunta): static
    {
        if (!$this->preguntas->contains($pregunta)) {
            $this->preguntas->add($pregunta);
            $pregunta->setDocumento($this);
        }

        return $this;
    }

    public function removePregunta(Pregunta $pregunta): static
    {
        if ($this->preguntas->removeElement($pregunta) && $pregunta->getDocumento() === $this) {
            $pregunta->setDocumento(null);
        }

        return $this;
    }

    public function __toString(): string
    {
        return $this->nombreOriginal ?? $this->nombreGuardado ?? 'Documento';
    }
}
