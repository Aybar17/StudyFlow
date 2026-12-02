// Ejercicios incluidos en la app: permiten practicar código y matemáticas sin configurar ninguna IA.
// El estilo de Python es el de clase: bucles for, append y funciones sencillas.

export const BANK = {
  python: [
    {
      tipo: 'codigo', lenguaje: 'python', nivel: 1,
      enunciado: 'Lee un número entero n y después n números enteros (uno por línea). Muestra la suma de los que sean pares.',
      plantilla: 'n = int(input("¿Cuántos números? "))\n# tu código aquí\n',
      solucion: 'n = int(input("¿Cuántos números? "))\nsuma = 0\nfor i in range(n):\n    x = int(input("Número: "))\n    if x % 2 == 0:\n        suma = suma + x\nprint("Suma de pares:", suma)',
      pruebas: [
        { descripcion: '4 números: 1, 2, 3, 4 → 6', entrada: '4\n1\n2\n3\n4', salidaContiene: ['6'] },
        { descripcion: 'Sin pares: 1, 3 → 0', entrada: '2\n1\n3', salidaContiene: ['0'] },
        { descripcion: 'Negativos: -2, 5, 8 → 6', entrada: '3\n-2\n5\n8', salidaContiene: ['6'] },
      ],
      pistas: ['Usa un acumulador que empiece en 0.', 'Un número es par si x % 2 == 0.'],
    },
    {
      tipo: 'codigo', lenguaje: 'python', nivel: 1,
      enunciado: 'Escribe una función contar_vocales(palabra) que devuelva cuántas vocales (a, e, i, o, u, sin importar mayúsculas) tiene la palabra.',
      plantilla: 'def contar_vocales(palabra):\n    # tu código aquí\n    return 0\n',
      solucion: 'def contar_vocales(palabra):\n    total = 0\n    for letra in palabra.lower():\n        if letra in "aeiou":\n            total = total + 1\n    return total',
      pruebas: [
        { descripcion: 'contar_vocales("Granada") == 3', comprobacion: 'contar_vocales("Granada") == 3' },
        { descripcion: 'contar_vocales("PYTHON") == 1', comprobacion: 'contar_vocales("PYTHON") == 1' },
        { descripcion: 'Cadena vacía → 0', comprobacion: 'contar_vocales("") == 0' },
      ],
      pistas: ['Recorre la palabra con un for.', 'Pasa la palabra a minúsculas con .lower().'],
    },
    {
      tipo: 'codigo', lenguaje: 'python', nivel: 2,
      enunciado: 'Escribe una función es_primo(n) que devuelva True si n es primo y False si no lo es (n ≥ 0).',
      plantilla: 'def es_primo(n):\n    # tu código aquí\n    return False\n',
      solucion: 'def es_primo(n):\n    if n < 2:\n        return False\n    for d in range(2, n):\n        if n % d == 0:\n            return False\n    return True',
      pruebas: [
        { descripcion: 'es_primo(7) es True', comprobacion: 'es_primo(7) == True' },
        { descripcion: 'es_primo(9) es False', comprobacion: 'es_primo(9) == False' },
        { descripcion: '0 y 1 no son primos', comprobacion: 'es_primo(0) == False and es_primo(1) == False' },
        { descripcion: 'es_primo(2) es True', comprobacion: 'es_primo(2) == True' },
      ],
      pistas: ['Comprueba los divisores desde 2 hasta n - 1.', 'Cuidado con los casos 0 y 1.'],
    },
    {
      tipo: 'codigo', lenguaje: 'python', nivel: 2,
      enunciado: 'Escribe una función frecuencias(texto) que devuelva un diccionario con cuántas veces aparece cada palabra (separadas por espacios).',
      plantilla: 'def frecuencias(texto):\n    dic = {}\n    # tu código aquí\n    return dic\n',
      solucion: 'def frecuencias(texto):\n    dic = {}\n    for palabra in texto.split():\n        if palabra in dic:\n            dic[palabra] = dic[palabra] + 1\n        else:\n            dic[palabra] = 1\n    return dic',
      pruebas: [
        { descripcion: '"a b a" → {"a": 2, "b": 1}', comprobacion: 'frecuencias("a b a") == {"a": 2, "b": 1}' },
        { descripcion: 'Texto vacío → {}', comprobacion: 'frecuencias("") == {}' },
        { descripcion: 'Una palabra repetida 3 veces', comprobacion: 'frecuencias("hola hola hola")["hola"] == 3' },
      ],
      pistas: ['texto.split() te da la lista de palabras.', 'Si la palabra ya está en el diccionario, suma 1; si no, créala con 1.'],
    },
    {
      tipo: 'codigo', lenguaje: 'python', nivel: 2,
      enunciado: 'Lee n y después n números. Guarda los números en una lista y muestra el mayor SIN usar max().',
      plantilla: 'n = int(input())\nlista = []\n# tu código aquí\n',
      solucion: 'n = int(input())\nlista = []\nfor i in range(n):\n    lista.append(int(input()))\nmayor = lista[0]\nfor x in lista:\n    if x > mayor:\n        mayor = x\nprint("El mayor es", mayor)',
      pruebas: [
        { descripcion: '3, 9, 4 → 9', entrada: '3\n3\n9\n4', salidaContiene: ['9'] },
        { descripcion: 'Todos negativos: -5, -2, -8 → -2', entrada: '3\n-5\n-2\n-8', salidaContiene: ['-2'] },
        { descripcion: 'Un solo número', entrada: '1\n42', salidaContiene: ['42'] },
      ],
      pistas: ['Empieza suponiendo que el mayor es el primero de la lista.', 'Si empiezas con mayor = 0, fallará con números negativos.'],
    },
  ],
  r: [
    {
      tipo: 'codigo', lenguaje: 'r', nivel: 1,
      enunciado: 'Escribe una función media_manual(v) que calcule la media de un vector numérico SIN usar mean().',
      plantilla: 'media_manual <- function(v) {\n  # tu código aquí\n}\n',
      solucion: 'media_manual <- function(v) {\n  suma <- 0\n  for (x in v) suma <- suma + x\n  suma / length(v)\n}',
      pruebas: [
        { descripcion: 'media_manual(c(2, 4, 6)) es 4', comprobacion: 'media_manual(c(2, 4, 6)) == 4' },
        { descripcion: 'Coincide con mean() en 1:10', comprobacion: 'abs(media_manual(1:10) - mean(1:10)) < 1e-9' },
      ],
      pistas: ['length(v) te da el número de elementos.'],
    },
    {
      tipo: 'codigo', lenguaje: 'r', nivel: 1,
      enunciado: 'Escribe una función pares(v) que devuelva solo los elementos pares del vector v.',
      plantilla: 'pares <- function(v) {\n  # tu código aquí\n}\n',
      solucion: 'pares <- function(v) {\n  v[v %% 2 == 0]\n}',
      pruebas: [
        { descripcion: 'pares(1:6) → 2 4 6', comprobacion: 'all(pares(1:6) == c(2, 4, 6)) && length(pares(1:6)) == 3' },
        { descripcion: 'Sin pares → vector vacío', comprobacion: 'length(pares(c(1, 3, 5))) == 0' },
      ],
      pistas: ['El operador módulo en R es %%.', 'Puedes filtrar con v[condición].'],
    },
    {
      tipo: 'codigo', lenguaje: 'r', nivel: 2,
      enunciado: 'Con el data frame notas <- data.frame(nombre = c("Ana", "Luis", "Eva", "Juan"), nota = c(7.5, 4, 9, 5)), muestra cuántos alumnos han aprobado (nota ≥ 5) y la nota media de los aprobados.',
      plantilla: 'notas <- data.frame(nombre = c("Ana", "Luis", "Eva", "Juan"), nota = c(7.5, 4, 9, 5))\n# tu código aquí\n',
      solucion: 'notas <- data.frame(nombre = c("Ana", "Luis", "Eva", "Juan"), nota = c(7.5, 4, 9, 5))\naprobados <- notas[notas$nota >= 5, ]\ncat("Aprobados:", nrow(aprobados), "\\n")\ncat("Media de aprobados:", mean(aprobados$nota), "\\n")',
      pruebas: [
        { descripcion: 'Hay 3 aprobados', salidaContiene: ['3'] },
        { descripcion: 'La media de los aprobados es 7.1667', salidaContiene: ['7.17'] },
      ],
      pistas: ['notas[notas$nota >= 5, ] filtra filas.', 'nrow() cuenta filas.'],
    },
  ],
  matematicas: [
    { tipo: 'ejercicio', nivel: 1, enunciado: 'Calcula la derivada de $f(x) = x^3 - 2x + 5$.', resultado: '3*x^2 - 2', variables: ['x'], solucion: 'Derivamos término a término: $(x^3)\' = 3x^2$, $(-2x)\' = -2$ y la constante se anula.\n\n$$f\'(x) = 3x^2 - 2$$', pistas: ['La derivada de $x^n$ es $n x^{n-1}$.'] },
    { tipo: 'ejercicio', nivel: 1, enunciado: 'Calcula $\\lim_{x \\to 2} \\dfrac{x^2 - 4}{x - 2}$.', resultado: '4', solucion: 'Es una indeterminación $0/0$. Factorizamos: $\\dfrac{(x-2)(x+2)}{x-2} = x + 2$, que en $x = 2$ vale $4$.', pistas: ['Factoriza el numerador como diferencia de cuadrados.'] },
    { tipo: 'ejercicio', nivel: 1, enunciado: 'Calcula el determinante de $A = \\begin{pmatrix} 2 & 1 \\\\ 5 & 3 \\end{pmatrix}$.', resultado: '1', solucion: '$\\det(A) = 2 \\cdot 3 - 1 \\cdot 5 = 6 - 5 = 1$.', pistas: ['Para 2×2: $ad - bc$.'] },
    { tipo: 'ejercicio', nivel: 2, enunciado: 'Calcula la inversa de $A = \\begin{pmatrix} 2 & 1 \\\\ 5 & 3 \\end{pmatrix}$. Escríbela como [[a, b], [c, d]].', resultado: '[[3, -1], [-5, 2]]', solucion: 'Como $\\det(A) = 1$, $A^{-1} = \\dfrac{1}{1}\\begin{pmatrix} 3 & -1 \\\\ -5 & 2 \\end{pmatrix}$.', pistas: ['Intercambia la diagonal principal y cambia el signo de la otra.'] },
    { tipo: 'ejercicio', nivel: 1, enunciado: 'Resuelve $x^2 - 5x + 6 = 0$. Si hay varias soluciones, sepáralas con punto y coma.', resultado: '2; 3', solucion: '$x = \\dfrac{5 \\pm \\sqrt{25 - 24}}{2} = \\dfrac{5 \\pm 1}{2}$, así que $x = 3$ o $x = 2$.', pistas: ['Usa la fórmula de la ecuación de segundo grado.'] },
    { tipo: 'ejercicio', nivel: 2, enunciado: 'Calcula $\\displaystyle\\int_0^1 (3x^2 + 1)\\,dx$.', resultado: '2', solucion: 'Una primitiva es $x^3 + x$. Por la regla de Barrow: $(1 + 1) - (0 + 0) = 2$.', pistas: ['Busca una primitiva y aplica la regla de Barrow.'] },
    { tipo: 'ejercicio', nivel: 2, enunciado: 'Calcula el producto $\\begin{pmatrix} 1 & 2 \\\\ 0 & 1 \\end{pmatrix} \\begin{pmatrix} 3 \\\\ 4 \\end{pmatrix}$. Escríbelo como [[a], [b]].', resultado: '[[11], [4]]', solucion: 'Fila por columna: $1\\cdot3 + 2\\cdot4 = 11$ y $0\\cdot3 + 1\\cdot4 = 4$.', pistas: ['Cada elemento es una fila de la primera por la columna de la segunda.'] },
  ],
};

export function bankFor(tipo, count = 6) {
  const list = tipo === 'programacion-python' ? BANK.python : tipo === 'programacion-r' ? BANK.r : tipo === 'matematicas' ? BANK.matematicas : [];
  return list.slice(0, count).map((a, i) => ({ ...a, id: `banco-${tipo}-${i}`, origen: 'banco' }));
}
