<?php

namespace App\DataFixtures;

use App\Entity\ContenidoExtraido;
use App\Entity\Documento;
use App\Entity\Materia;
use App\Entity\Pregunta;
use App\Entity\RespuestaUsuario;
use App\Entity\Resumen;
use App\Entity\Tema;
use App\Entity\Usuario;
use Doctrine\Bundle\FixturesBundle\Fixture;
use Doctrine\Persistence\ObjectManager;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

class AppFixtures extends Fixture
{
    public function __construct(
        private readonly UserPasswordHasherInterface $passwordHasher,
    ) {
    }

    public function load(ObjectManager $manager): void
    {
        $usuarios = [];

        foreach ([
            ['nombre' => 'Ana Garcia', 'email' => 'ana@example.com', 'rol' => 'ROLE_USER'],
            ['nombre' => 'Carlos Lopez', 'email' => 'carlos@example.com', 'rol' => 'ROLE_ADMIN'],
        ] as $data) {
            $usuario = (new Usuario())
                ->setNombre($data['nombre'])
                ->setEmail($data['email'])
                ->setRol($data['rol'])
                ->setFechaRegistro(new \DateTimeImmutable('-'.random_int(10, 40).' days'));
            $usuario->setPassword($this->passwordHasher->hashPassword($usuario, 'demo1234'));

            $manager->persist($usuario);
            $usuarios[] = $usuario;
        }

        $materias = [];

        $materiaProgramacion = (new Materia())
            ->setNombre('Programacion')
            ->setDescripcion('Fundamentos de algoritmia, estructuras de control y programacion orientada a objetos.');
        $manager->persist($materiaProgramacion);
        $materias[] = $materiaProgramacion;

        $materiaBasesDatos = (new Materia())
            ->setNombre('Bases de Datos')
            ->setDescripcion('Modelado relacional, SQL y normalizacion.');
        $manager->persist($materiaBasesDatos);
        $materias[] = $materiaBasesDatos;

        $temas = [];

        foreach ([
            [$materiaProgramacion, 1, 'Variables y tipos', 'Introduccion a variables, tipos primitivos y conversiones.'],
            [$materiaProgramacion, 2, 'Control de flujo', 'Condicionales, bucles y funciones.'],
            [$materiaBasesDatos, 1, 'Modelo entidad-relacion', 'Analisis de entidades, atributos y cardinalidades.'],
            [$materiaBasesDatos, 2, 'Consultas SQL', 'Consultas SELECT, joins y agregaciones.'],
        ] as [$materia, $numeroTema, $titulo, $descripcion]) {
            $tema = (new Tema())
                ->setMateria($materia)
                ->setNumeroTema($numeroTema)
                ->setTitulo($titulo)
                ->setDescripcion($descripcion);

            $manager->persist($tema);
            $temas[] = $tema;
        }

        $documentos = [];

        foreach ([
            [
                'usuario' => $usuarios[0],
                'tema' => $temas[0],
                'nombreOriginal' => 'apuntes-variables.pdf',
                'nombreGuardado' => 'apuntes_variables_001.pdf',
                'rutaArchivo' => '/uploads/apuntes_variables_001.pdf',
                'estado' => 'procesado',
                'resumenTipo' => 'automatico',
                'enunciado' => 'Que sentencia permite repetir un bloque mientras se cumple una condicion?',
                'respuestaCorrecta' => 'while',
            ],
            [
                'usuario' => $usuarios[1],
                'tema' => $temas[3],
                'nombreOriginal' => 'sql-joins.pdf',
                'nombreGuardado' => 'sql_joins_001.pdf',
                'rutaArchivo' => '/uploads/sql_joins_001.pdf',
                'estado' => 'procesado',
                'resumenTipo' => 'estudio',
                'enunciado' => 'Que tipo de join devuelve solo las filas coincidentes en ambas tablas?',
                'respuestaCorrecta' => 'inner join',
            ],
        ] as $index => $data) {
            $documento = (new Documento())
                ->setUsuario($data['usuario'])
                ->setTema($data['tema'])
                ->setNombreOriginal($data['nombreOriginal'])
                ->setNombreGuardado($data['nombreGuardado'])
                ->setRutaArchivo($data['rutaArchivo'])
                ->setEstadoProcesamiento($data['estado'])
                ->setFechaSubida(new \DateTimeImmutable('-'.($index + 1).' days'));

            $contenidoExtraido = (new ContenidoExtraido())
                ->setDocumento($documento)
                ->setTextoExtraido('Contenido extraido de ejemplo para '.$data['nombreOriginal'])
                ->setFechaExtraccion(new \DateTimeImmutable('-'.($index + 1).' days +2 hours'));
            $documento->setContenidoExtraido($contenidoExtraido);

            $resumen = (new Resumen())
                ->setDocumento($documento)
                ->setTitulo('Resumen de '.$data['tema']->getTitulo())
                ->setContenido('Resumen generado automaticamente para el documento '.$data['nombreOriginal'].'.')
                ->setTipoResumen($data['resumenTipo'])
                ->setFechaGeneracion(new \DateTimeImmutable('-'.($index + 1).' days +3 hours'));

            $pregunta = (new Pregunta())
                ->setDocumento($documento)
                ->setEnunciado($data['enunciado'])
                ->setTipo('multiple_choice')
                ->setOpcionA('for')
                ->setOpcionB('if')
                ->setOpcionC('while')
                ->setOpcionD('switch')
                ->setRespuestaCorrecta($data['respuestaCorrecta'])
                ->setDificultad(2);

            $respuestaUsuario = (new RespuestaUsuario())
                ->setUsuario($data['usuario'])
                ->setPregunta($pregunta)
                ->setRespuestaUsuario($data['respuestaCorrecta'])
                ->setEsCorrecta(true)
                ->setPuntuacion(1.0)
                ->setFeedback('Respuesta correcta.')
                ->setFechaRespuesta(new \DateTimeImmutable('-'.($index + 1).' days +5 hours'));

            $manager->persist($documento);
            $manager->persist($contenidoExtraido);
            $manager->persist($resumen);
            $manager->persist($pregunta);
            $manager->persist($respuestaUsuario);

            $documentos[] = $documento;
        }

        $manager->flush();
    }
}
