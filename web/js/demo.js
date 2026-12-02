// Apuntes de ejemplo escritos para la demo de StudyFlow.
export const DEMO_TEORIA = {
  nombre: 'Análisis de datos',
  tipo: 'teoria',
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

export const DEMO_PROGRAMACION = {
  nombre: 'Introducción a la Programación',
  tipo: 'programacion-python',
  temas: [{
    nombre: 'Tema 4 · Listas, bucles y diccionarios',
    documento: 'apuntes-tema-4.txt',
    texto: `Una lista es una secuencia ordenada de elementos que puede cambiar. Se crea con corchetes, por ejemplo lista = [3, 7, 1], y se accede a cada elemento por su índice, que empieza en cero.

El método append añade un elemento al final de la lista. Es la forma habitual de construir una lista dentro de un bucle: se crea una lista vacía y se van añadiendo los valores con lista.append(valor).

El bucle for recorre los elementos de una secuencia uno a uno. La función range genera una secuencia de números enteros y se usa para repetir un bloque un número fijo de veces, por ejemplo for i in range(n).

Un acumulador es una variable que guarda un resultado parcial dentro de un bucle. Debe inicializarse antes del bucle, normalmente con cero para sumas o con una lista vacía para recoger valores.

La función input lee una línea escrita por teclado y la devuelve siempre como texto. Para trabajar con números hay que convertir el resultado con int o float.

Un diccionario guarda parejas de clave y valor. Se accede a un valor por su clave, por ejemplo edades["Ana"], y se comprueba si una clave existe con el operador in.

Una función agrupa un bloque de código con un nombre y unos parámetros. La instrucción return devuelve un resultado a quien llamó a la función y termina su ejecución.

Un error frecuente es inicializar el acumulador dentro del bucle, porque entonces se reinicia en cada vuelta. Otro error típico es confundir el índice de un elemento con su valor al recorrer una lista.`,
  }],
};

export const DEMO_ALGEBRA = {
  nombre: 'Álgebra Lineal',
  tipo: 'matematicas',
  temas: [{
    nombre: 'Tema 2 · Matrices y determinantes',
    documento: 'apuntes-tema-2-algebra.txt',
    texto: `Una matriz es una tabla rectangular de números organizada en filas y columnas. Una matriz de orden m por n tiene m filas y n columnas.

El producto de dos matrices solo está definido cuando el número de columnas de la primera coincide con el número de filas de la segunda. Cada elemento del producto se obtiene multiplicando una fila de la primera matriz por una columna de la segunda.

El producto de matrices no es conmutativo: en general, A por B no es igual a B por A. Sí es asociativo y distributivo respecto a la suma.

El determinante es un número asociado a una matriz cuadrada. Para una matriz de orden dos, el determinante es el producto de la diagonal principal menos el producto de la otra diagonal.

Una matriz cuadrada es invertible si y solo si su determinante es distinto de cero. La matriz inversa de A es la matriz que, multiplicada por A, da la matriz identidad.

El rango de una matriz es el número máximo de filas o columnas linealmente independientes. El teorema de Rouché-Frobenius relaciona el rango de la matriz de coeficientes y el de la matriz ampliada para saber si un sistema tiene solución.`,
  }],
};

export const DEMOS = [DEMO_TEORIA, DEMO_PROGRAMACION, DEMO_ALGEBRA];
// Compatibilidad con las pruebas anteriores
export const DEMO = DEMO_TEORIA;
