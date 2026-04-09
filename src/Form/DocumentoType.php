<?php

namespace App\Form;

use App\Entity\Documento;
use App\Entity\Tema;
use Symfony\Bridge\Doctrine\Form\Type\EntityType;
use Symfony\Component\Form\AbstractType;
use Symfony\Component\Form\Extension\Core\Type\FileType;
use Symfony\Component\Form\FormBuilderInterface;
use Symfony\Component\OptionsResolver\OptionsResolver;
use Symfony\Component\Validator\Constraints\File;
use Symfony\Component\Validator\Constraints\NotNull;

class DocumentoType extends AbstractType
{
    public function buildForm(FormBuilderInterface $builder, array $options): void
    {
        $fileConstraints = [
            new File(
                maxSize: '10M',
                maxSizeMessage: 'El PDF no puede superar los 10 MB.',
                extensions: ['pdf'],
                extensionsMessage: 'Debes subir un archivo en formato PDF.',
                mimeTypes: ['application/pdf'],
                mimeTypesMessage: 'El archivo seleccionado no es un PDF válido.',
            ),
        ];

        if ($options['require_file']) {
            $fileConstraints[] = new NotNull(message: 'Debes seleccionar un archivo PDF.');
        }

        $builder
            ->add('archivo', FileType::class, [
                'label' => 'PDF',
                'mapped' => false,
                'required' => $options['require_file'],
                'help' => $options['require_file']
                    ? 'Selecciona un archivo PDF para almacenarlo en /uploads.'
                    : 'Sube un nuevo PDF solo si quieres reemplazar el archivo actual.',
                'attr' => [
                    'accept' => 'application/pdf,.pdf',
                ],
                'constraints' => $fileConstraints,
            ])
            ->add('estadoProcesamiento')
            ->add('tema', EntityType::class, [
                'class' => Tema::class,
                'choice_label' => fn (Tema $tema) => (string) $tema,
                'placeholder' => 'Selecciona un tema',
            ])
        ;
    }

    public function configureOptions(OptionsResolver $resolver): void
    {
        $resolver->setDefaults([
            'data_class' => Documento::class,
            'require_file' => true,
        ]);

        $resolver->setAllowedTypes('require_file', 'bool');
    }
}
