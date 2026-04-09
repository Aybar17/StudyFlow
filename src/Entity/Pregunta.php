<?php

namespace App\Entity;

use App\Repository\PreguntaRepository;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity(repositoryClass: PreguntaRepository::class)]
#[ORM\Table(
    name: 'pregunta',
    indexes: [new ORM\Index(name: 'idx_pregunta_documento', columns: ['id_documento'])]
)]
class Pregunta
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column(name: 'id_pregunta')]
    private ?int $id = null;

    #[ORM\Column(type: Types::TEXT)]
    private ?string $enunciado = null;

    #[ORM\Column(length: 50)]
    private ?string $tipo = null;

    #[ORM\Column(name: 'opcion_a', length: 255, nullable: true)]
    private ?string $opcionA = null;

    #[ORM\Column(name: 'opcion_b', length: 255, nullable: true)]
    private ?string $opcionB = null;

    #[ORM\Column(name: 'opcion_c', length: 255, nullable: true)]
    private ?string $opcionC = null;

    #[ORM\Column(name: 'opcion_d', length: 255, nullable: true)]
    private ?string $opcionD = null;

    #[ORM\Column(name: 'respuesta_correcta', length: 255)]
    private ?string $respuestaCorrecta = null;

    #[ORM\Column(type: Types::SMALLINT)]
    private ?int $dificultad = null;

    #[ORM\ManyToOne(inversedBy: 'preguntas')]
    #[ORM\JoinColumn(name: 'id_documento', referencedColumnName: 'id_documento', nullable: false, onDelete: 'CASCADE')]
    private ?Documento $documento = null;

    /**
     * @var Collection<int, RespuestaUsuario>
     */
    #[ORM\OneToMany(mappedBy: 'pregunta', targetEntity: RespuestaUsuario::class, cascade: ['persist', 'remove'], orphanRemoval: true)]
    private Collection $respuestasUsuario;

    public function __construct()
    {
        $this->respuestasUsuario = new ArrayCollection();
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getEnunciado(): ?string
    {
        return $this->enunciado;
    }

    public function setEnunciado(string $enunciado): static
    {
        $this->enunciado = $enunciado;

        return $this;
    }

    public function getTipo(): ?string
    {
        return $this->tipo;
    }

    public function setTipo(string $tipo): static
    {
        $this->tipo = $tipo;

        return $this;
    }

    public function getOpcionA(): ?string
    {
        return $this->opcionA;
    }

    public function setOpcionA(?string $opcionA): static
    {
        $this->opcionA = $opcionA;

        return $this;
    }

    public function getOpcionB(): ?string
    {
        return $this->opcionB;
    }

    public function setOpcionB(?string $opcionB): static
    {
        $this->opcionB = $opcionB;

        return $this;
    }

    public function getOpcionC(): ?string
    {
        return $this->opcionC;
    }

    public function setOpcionC(?string $opcionC): static
    {
        $this->opcionC = $opcionC;

        return $this;
    }

    public function getOpcionD(): ?string
    {
        return $this->opcionD;
    }

    public function setOpcionD(?string $opcionD): static
    {
        $this->opcionD = $opcionD;

        return $this;
    }

    public function getRespuestaCorrecta(): ?string
    {
        return $this->respuestaCorrecta;
    }

    public function setRespuestaCorrecta(string $respuestaCorrecta): static
    {
        $this->respuestaCorrecta = $respuestaCorrecta;

        return $this;
    }

    public function getDificultad(): ?int
    {
        return $this->dificultad;
    }

    public function setDificultad(int $dificultad): static
    {
        $this->dificultad = $dificultad;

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

    /**
     * @return Collection<int, RespuestaUsuario>
     */
    public function getRespuestasUsuario(): Collection
    {
        return $this->respuestasUsuario;
    }

    public function addRespuestaUsuario(RespuestaUsuario $respuestaUsuario): static
    {
        if (!$this->respuestasUsuario->contains($respuestaUsuario)) {
            $this->respuestasUsuario->add($respuestaUsuario);
            $respuestaUsuario->setPregunta($this);
        }

        return $this;
    }

    public function removeRespuestaUsuario(RespuestaUsuario $respuestaUsuario): static
    {
        if ($this->respuestasUsuario->removeElement($respuestaUsuario) && $respuestaUsuario->getPregunta() === $this) {
            $respuestaUsuario->setPregunta(null);
        }

        return $this;
    }
}
