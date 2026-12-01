// Apuntes de ejemplo escritos para la demo de StudyFlow.
export const DEMO = {
  nombre: 'Análisis de datos',
  temas: [
    {
      nombre: 'Tema 1 · Análisis exploratorio',
      documento: 'apuntes-tema-1.txt',
      texto: `El análisis exploratorio de datos es la primera fase de cualquier estudio con datos. Su objetivo es conocer el conjunto de datos antes de construir modelos o sacar conclusiones.

Una variable cuantitativa toma valores numéricos que se pueden ordenar y operar, como la edad o el precio de una vivienda. Una variable cualitativa, en cambio, describe categorías, como el color de un coche o el grupo de clase de un estudiante.

La media aritmética resume el centro de una variable cuantitativa sumando todos los valores y dividiendo entre el número de observaciones. La mediana es el valor central cuando los datos están ordenados y resulta más robusta que la media frente a valores atípicos.

La desviación típica mide cuánto se alejan los datos de la media. Una desviación típica pequeña indica que los valores están concentrados, mientras que una grande indica mucha dispersión.

Los valores atípicos son observaciones muy alejadas del resto. Pueden deberse a errores de medida, pero también pueden contener información importante, por lo que conviene revisarlos antes de eliminarlos.

El histograma representa la distribución de una variable cuantitativa agrupando los valores en intervalos. El diagrama de caja muestra la mediana, los cuartiles y los valores atípicos en un solo gráfico.

Los valores perdidos aparecen cuando falta información en algunas observaciones. Antes de analizarlos hay que decidir si se eliminan las filas afectadas o si se imputan con un valor razonable, como la mediana de la variable.

La correlación mide la relación lineal entre dos variables cuantitativas y toma valores entre menos uno y uno. Una correlación alta no implica causalidad, porque puede existir una tercera variable que explique ambas.`,
    },
    {
      nombre: 'Tema 2 · Visualización',
      documento: 'apuntes-tema-2.txt',
      texto: `La visualización de datos sirve para comunicar patrones que serían difíciles de ver en una tabla. Un buen gráfico responde a una pregunta concreta y elimina todo lo que no ayuda a responderla.

El gráfico de barras compara una cantidad entre categorías. Las barras deben empezar en cero, porque la longitud de cada barra es lo que el lector compara.

El gráfico de líneas muestra la evolución de una variable a lo largo del tiempo. Es la mejor opción cuando interesa ver tendencias, subidas y bajadas entre periodos consecutivos.

El diagrama de dispersión representa dos variables cuantitativas como puntos en un plano. Permite detectar relaciones, grupos de observaciones y valores atípicos de un vistazo.

El color debe usarse con intención. Una paleta secuencial representa valores ordenados de menor a mayor, mientras que una paleta divergente resalta la distancia respecto a un punto central, como el cero.

En R, el paquete ggplot2 construye los gráficos por capas siguiendo la gramática de los gráficos. Primero se indican los datos y la estética, y después se añaden las geometrías, las escalas y las etiquetas.

Un gráfico engañoso puede llevar a conclusiones falsas. Los ejes truncados, las escalas distintas entre paneles y los efectos tridimensionales son errores frecuentes que conviene evitar.`,
    },
  ],
};
