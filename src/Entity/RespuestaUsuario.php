<?php

namespace App\Entity;

use App\Repository\RespuestaUsuarioRepository;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity(repositoryClass: RespuestaUsuarioRepository::class)]
#[ORM\Table(
    name: 'respuesta_usuario',
    indexes: [
        new ORM\Index(name: 'idx_respuesta_usuario_usuario', columns: ['id_usuario']),
        new ORM\Index(name: 'idx_respuesta_usuario_pregunta', columns: ['id_pregunta']),
    ]
)]
class RespuestaUsuario
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column(name: 'id_respuesta')]
    private ?int $id = null;

    #[ORM\Column(name: 'respuesta_usuario', type: Types::TEXT)]
    private ?string $respuestaUsuario = null;

    #[ORM\Column(name: 'es_correcta', nullable: true)]
    private ?bool $esCorrecta = null;

    #[ORM\Column(nullable: true)]
    private ?float $puntuacion = null;

    #[ORM\Column(type: Types::TEXT, nullable: true)]
    private ?string $feedback = null;

    #[ORM\Column(name: 'fecha_respuesta', type: Types::DATETIME_IMMUTABLE)]
    private ?\DateTimeImmutable $fechaRespuesta = null;

    #[ORM\ManyToOne(inversedBy: 'respuestasUsuario')]
    #[ORM\JoinColumn(name: 'id_usuario', referencedColumnName: 'id_usuario', nullable: false, onDelete: 'CASCADE')]
    private ?Usuario $usuario = null;

    #[ORM\ManyToOne(inversedBy: 'respuestasUsuario')]
    #[ORM\JoinColumn(name: 'id_pregunta', referencedColumnName: 'id_pregunta', nullable: false, onDelete: 'CASCADE')]
    private ?Pregunta $pregunta = null;

    public function __construct()
    {
        $this->fechaRespuesta = new \DateTimeImmutable();
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getRespuestaUsuario(): ?string
    {
        return $this->respuestaUsuario;
    }

    public function setRespuestaUsuario(string $respuestaUsuario): static
    {
        $this->respuestaUsuario = $respuestaUsuario;

        return $this;
    }

    public function isEsCorrecta(): ?bool
    {
        return $this->esCorrecta;
    }

    public function setEsCorrecta(?bool $esCorrecta): static
    {
        $this->esCorrecta = $esCorrecta;

        return $this;
    }

    public function getPuntuacion(): ?float
    {
        return $this->puntuacion;
    }

    public function setPuntuacion(?float $puntuacion): static
    {
        $this->puntuacion = $puntuacion;

        return $this;
    }

    public function getFeedback(): ?string
    {
        return $this->feedback;
    }

    public function setFeedback(?string $feedback): static
    {
        $this->feedback = $feedback;

        return $this;
    }

    public function getFechaRespuesta(): ?\DateTimeImmutable
    {
        return $this->fechaRespuesta;
    }

    public function setFechaRespuesta(\DateTimeImmutable $fechaRespuesta): static
    {
        $this->fechaRespuesta = $fechaRespuesta;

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

    public function getPregunta(): ?Pregunta
    {
        return $this->pregunta;
    }

    public function setPregunta(?Pregunta $pregunta): static
    {
        $this->pregunta = $pregunta;

        return $this;
    }
}
