<?php

namespace App\Entity;

use App\Repository\UsuarioRepository;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Security\Core\User\PasswordAuthenticatedUserInterface;
use Symfony\Component\Security\Core\User\UserInterface;

#[ORM\Entity(repositoryClass: UsuarioRepository::class)]
#[ORM\Table(name: 'usuario')]
class Usuario implements UserInterface, PasswordAuthenticatedUserInterface
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column(name: 'id_usuario')]
    private ?int $id = null;

    #[ORM\Column(length: 120)]
    private ?string $nombre = null;

    #[ORM\Column(length: 180, unique: true)]
    private ?string $email = null;

    #[ORM\Column(length: 255)]
    private ?string $password = null;

    #[ORM\Column(length: 50)]
    private ?string $rol = null;

    #[ORM\Column(name: 'fecha_registro', type: Types::DATETIME_IMMUTABLE)]
    private ?\DateTimeImmutable $fechaRegistro = null;

    /**
     * @var Collection<int, Documento>
     */
    #[ORM\OneToMany(mappedBy: 'usuario', targetEntity: Documento::class, cascade: ['persist'])]
    private Collection $documentos;

    /**
     * @var Collection<int, RespuestaUsuario>
     */
    #[ORM\OneToMany(mappedBy: 'usuario', targetEntity: RespuestaUsuario::class, cascade: ['persist'])]
    private Collection $respuestasUsuario;

    public function __construct()
    {
        $this->documentos = new ArrayCollection();
        $this->respuestasUsuario = new ArrayCollection();
        $this->fechaRegistro = new \DateTimeImmutable();
        $this->rol = 'ROLE_USER';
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

    public function getEmail(): ?string
    {
        return $this->email;
    }

    public function setEmail(string $email): static
    {
        $this->email = $email;

        return $this;
    }

    public function getPassword(): ?string
    {
        return $this->password;
    }

    public function setPassword(string $password): static
    {
        $this->password = $password;

        return $this;
    }

    public function getRol(): ?string
    {
        return $this->rol;
    }

    public function setRol(string $rol): static
    {
        $this->rol = $rol;

        return $this;
    }

    /**
     * @return list<string>
     */
    public function getRoles(): array
    {
        $roles = [$this->rol ?: 'ROLE_USER'];
        $roles[] = 'ROLE_USER';

        return array_values(array_unique($roles));
    }

    public function getUserIdentifier(): string
    {
        return $this->email ?? '';
    }

    public function eraseCredentials(): void
    {
    }

    public function getFechaRegistro(): ?\DateTimeImmutable
    {
        return $this->fechaRegistro;
    }

    public function setFechaRegistro(\DateTimeImmutable $fechaRegistro): static
    {
        $this->fechaRegistro = $fechaRegistro;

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
            $documento->setUsuario($this);
        }

        return $this;
    }

    public function removeDocumento(Documento $documento): static
    {
        if ($this->documentos->removeElement($documento) && $documento->getUsuario() === $this) {
            $documento->setUsuario(null);
        }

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
            $respuestaUsuario->setUsuario($this);
        }

        return $this;
    }

    public function removeRespuestaUsuario(RespuestaUsuario $respuestaUsuario): static
    {
        if ($this->respuestasUsuario->removeElement($respuestaUsuario) && $respuestaUsuario->getUsuario() === $this) {
            $respuestaUsuario->setUsuario(null);
        }

        return $this;
    }

    public function __toString(): string
    {
        return sprintf('%s <%s>', $this->nombre ?? 'Usuario', $this->email ?? 'sin-email');
    }
}
