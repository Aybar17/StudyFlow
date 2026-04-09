<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Auto-generated Migration: Please modify to your needs!
 */
final class Version20260409104334 extends AbstractMigration
{
    public function getDescription(): string
    {
        return '';
    }

    public function up(Schema $schema): void
    {
        // this up() migration is auto-generated, please modify it to your needs
        $this->addSql('CREATE TABLE contenido_extraido (id_contenido INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, texto_extraido CLOB NOT NULL, fecha_extraccion DATETIME NOT NULL, id_documento INTEGER NOT NULL, CONSTRAINT FK_226551DC368492E0 FOREIGN KEY (id_documento) REFERENCES documento (id_documento) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('CREATE UNIQUE INDEX UNIQ_226551DC368492E0 ON contenido_extraido (id_documento)');
        $this->addSql('CREATE TABLE documento (id_documento INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, nombre_original VARCHAR(255) NOT NULL, nombre_guardado VARCHAR(255) NOT NULL, ruta_archivo VARCHAR(500) NOT NULL, fecha_subida DATETIME NOT NULL, estado_procesamiento VARCHAR(50) NOT NULL, id_usuario INTEGER NOT NULL, id_tema INTEGER NOT NULL, CONSTRAINT FK_B6B12EC7FCF8192D FOREIGN KEY (id_usuario) REFERENCES usuario (id_usuario) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE, CONSTRAINT FK_B6B12EC7EAC3B93A FOREIGN KEY (id_tema) REFERENCES tema (id_tema) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('CREATE UNIQUE INDEX UNIQ_B6B12EC71603ADEF ON documento (nombre_guardado)');
        $this->addSql('CREATE INDEX IDX_B6B12EC7FCF8192D ON documento (id_usuario)');
        $this->addSql('CREATE INDEX IDX_B6B12EC7EAC3B93A ON documento (id_tema)');
        $this->addSql('CREATE TABLE materia (id_materia INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, nombre VARCHAR(120) NOT NULL, descripcion CLOB DEFAULT NULL)');
        $this->addSql('CREATE TABLE pregunta (id_pregunta INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, enunciado CLOB NOT NULL, tipo VARCHAR(50) NOT NULL, opcion_a VARCHAR(255) DEFAULT NULL, opcion_b VARCHAR(255) DEFAULT NULL, opcion_c VARCHAR(255) DEFAULT NULL, opcion_d VARCHAR(255) DEFAULT NULL, respuesta_correcta VARCHAR(255) NOT NULL, dificultad SMALLINT NOT NULL, id_documento INTEGER NOT NULL, CONSTRAINT FK_AEE0E1F7368492E0 FOREIGN KEY (id_documento) REFERENCES documento (id_documento) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('CREATE INDEX IDX_AEE0E1F7368492E0 ON pregunta (id_documento)');
        $this->addSql('CREATE TABLE respuesta_usuario (id_respuesta INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, respuesta_usuario CLOB NOT NULL, es_correcta BOOLEAN DEFAULT NULL, puntuacion DOUBLE PRECISION DEFAULT NULL, feedback CLOB DEFAULT NULL, fecha_respuesta DATETIME NOT NULL, id_usuario INTEGER NOT NULL, id_pregunta INTEGER NOT NULL, CONSTRAINT FK_306E2239FCF8192D FOREIGN KEY (id_usuario) REFERENCES usuario (id_usuario) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE, CONSTRAINT FK_306E2239FE3B0D62 FOREIGN KEY (id_pregunta) REFERENCES pregunta (id_pregunta) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('CREATE INDEX IDX_306E2239FCF8192D ON respuesta_usuario (id_usuario)');
        $this->addSql('CREATE INDEX IDX_306E2239FE3B0D62 ON respuesta_usuario (id_pregunta)');
        $this->addSql('CREATE TABLE resumen (id_resumen INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, titulo VARCHAR(255) NOT NULL, contenido CLOB NOT NULL, fecha_generacion DATETIME NOT NULL, tipo_resumen VARCHAR(50) NOT NULL, id_documento INTEGER NOT NULL, CONSTRAINT FK_AEBEC1EA368492E0 FOREIGN KEY (id_documento) REFERENCES documento (id_documento) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('CREATE INDEX IDX_AEBEC1EA368492E0 ON resumen (id_documento)');
        $this->addSql('CREATE TABLE tema (id_tema INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, titulo VARCHAR(150) NOT NULL, descripcion CLOB DEFAULT NULL, numero_tema INTEGER NOT NULL, id_materia INTEGER NOT NULL, CONSTRAINT FK_61E3A538B36DFBF4 FOREIGN KEY (id_materia) REFERENCES materia (id_materia) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('CREATE INDEX IDX_61E3A538B36DFBF4 ON tema (id_materia)');
        $this->addSql('CREATE TABLE usuario (id_usuario INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, nombre VARCHAR(120) NOT NULL, email VARCHAR(180) NOT NULL, password VARCHAR(255) NOT NULL, rol VARCHAR(50) NOT NULL, fecha_registro DATETIME NOT NULL)');
        $this->addSql('CREATE UNIQUE INDEX UNIQ_2265B05DE7927C74 ON usuario (email)');
        $this->addSql('DROP TABLE document');
    }

    public function down(Schema $schema): void
    {
        // this down() migration is auto-generated, please modify it to your needs
        $this->addSql('CREATE TABLE document (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, title VARCHAR(255) NOT NULL COLLATE "BINARY", original_name VARCHAR(255) NOT NULL COLLATE "BINARY", stored_name VARCHAR(255) NOT NULL COLLATE "BINARY", file_path VARCHAR(255) NOT NULL COLLATE "BINARY", mime_type VARCHAR(100) DEFAULT NULL COLLATE "BINARY", size INTEGER DEFAULT NULL, created_at DATETIME NOT NULL, exit VARCHAR(255) NOT NULL COLLATE "BINARY")');
        $this->addSql('DROP TABLE contenido_extraido');
        $this->addSql('DROP TABLE documento');
        $this->addSql('DROP TABLE materia');
        $this->addSql('DROP TABLE pregunta');
        $this->addSql('DROP TABLE respuesta_usuario');
        $this->addSql('DROP TABLE resumen');
        $this->addSql('DROP TABLE tema');
        $this->addSql('DROP TABLE usuario');
    }
}
