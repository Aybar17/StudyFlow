<?php

namespace App\Form;

use App\Entity\Materia;
use App\Entity\Tema;
use Symfony\Bridge\Doctrine\Form\Type\EntityType;
use Symfony\Component\Form\AbstractType;
use Symfony\Component\Form\Extension\Core\Type\IntegerType;
use Symfony\Component\Form\Extension\Core\Type\TextareaType;
use Symfony\Component\Form\FormBuilderInterface;
use Symfony\Component\OptionsResolver\OptionsResolver;

class TemaType extends AbstractType
{
    public function buildForm(FormBuilderInterface $builder, array $options): void
    {
        $builder
            ->add('titulo')
            ->add('descripcion', TextareaType::class, [
                'required' => false,
                'attr' => ['rows' => 5],
            ])
            ->add('numeroTema', IntegerType::class, [
                'label' => 'Numero de tema',
            ])
            ->add('materia', EntityType::class, [
                'class' => Materia::class,
                'choice_label' => 'nombre',
                'placeholder' => 'Selecciona una materia',
            ])
        ;
    }

    public function configureOptions(OptionsResolver $resolver): void
    {
        $resolver->setDefaults([
            'data_class' => Tema::class,
        ]);
    }
}
