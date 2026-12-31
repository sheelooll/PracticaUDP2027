"""Genera los datos simulados de frontend/data.

Ejecuta cada solución y cada caso de prueba con Python real: si un ejercicio
tiene un error, el script falla y no escribe nada.

Uso:  python3 tools/generar_datos.py
"""
import contextlib
import io
import json
import random
import re
import textwrap
import zipfile
from datetime import date, timedelta
from pathlib import Path
from xml.sax.saxutils import escape

DATA = Path(__file__).resolve().parent.parent / "frontend" / "data"
rnd = random.Random(2027)


def d(texto):
    return textwrap.dedent(texto).strip("\n")


def ejecutar(codigo):
    """Corre el código y devuelve (salida, espacio de nombres)."""
    ns, buf = {"__name__": "__main__"}, io.StringIO()
    with contextlib.redirect_stdout(buf):
        exec(compile(codigo, "<ejercicio>", "exec"), ns)
    return buf.getvalue().rstrip("\n"), ns


# ---------------------------------------------------------------- ontología
ONTOLOGIA = [
    ("variables", "Variables y tipos", "Nombres, asignación, tipos básicos y conversión",
     ["Asignación", "Tipos numéricos", "Cadenas", "Conversión de tipos"]),
    ("condicionales", "Condicionales", "Decisiones con if, elif y else",
     ["if / else", "elif", "Operadores lógicos"]),
    ("bucles", "Bucles", "Repetición con for y while",
     ["for y range", "while", "break y continue", "Acumuladores"]),
    ("funciones", "Funciones", "Definición, parámetros y retorno",
     ["Parámetros", "return", "Valores por defecto", "Recursión"]),
    ("estructuras", "Estructuras de datos", "Listas, tuplas, diccionarios y conjuntos",
     ["Listas", "Diccionarios", "Tuplas y conjuntos", "Comprensiones"]),
    ("poo", "Programación orientada a objetos", "Clases, objetos, métodos y herencia",
     ["Clases y objetos", "Métodos", "Herencia"]),
    ("archivos", "Archivos y excepciones", "Lectura, escritura y manejo de errores",
     ["Lectura y escritura", "try / except", "raise"]),
]

EJERCICIOS = []
ELO_DIF = {1: 1000, 2: 1250, 3: 1500}


def agregar(nombre, tema, subtema, tipo, dificultad, enunciado, contenido, uso="clase"):
    n = len(EJERCICIOS) + 1
    EJERCICIOS.append({
        "id": f"ej-{n:02d}", "nombre": nombre, "tema": tema, "subtema": subtema,
        "tipo": tipo, "uso": uso, "dificultad": dificultad, "elo": ELO_DIF[dificultad],
        "enunciado": enunciado,
        "fecha": (date(2026, 9, 7) + timedelta(days=(n * 37) % 95)).isoformat(),
        "autorId": "prof-01", "contenido": contenido,
    })


def arrastre(nombre, tema, subtema, dif, enunciado, codigo, distractores, uso="clase"):
    codigo = d(codigo)
    salida, _ = ejecutar(re.sub(r"\{\{(.+?)\}\}", r"\1", codigo))
    agregar(nombre, tema, subtema, "arrastre", dif, enunciado,
            {"codigo": codigo, "distractores": distractores, "salidaEsperada": salida}, uso)


def explicacion(nombre, tema, subtema, dif, enunciado, lineas, uso="clase"):
    salida, _ = ejecutar("\n".join(c for c, _ in lineas))
    agregar(nombre, tema, subtema, "explicacion", dif, enunciado,
            {"lineas": [{"codigo": c, "explicacion": e} for c, e in lineas],
             "salidaEsperada": salida}, uso)


def desde_cero(nombre, tema, subtema, dif, enunciado, inicial, solucion, requiere, casos=(), uso="clase"):
    solucion = d(solucion)
    salida, ns = ejecutar(solucion)
    assert salida, f"{nombre}: la solución no imprime nada"
    casos_ok = [{"entrada": c, "salida": repr(eval(c, ns))} for c in casos]
    agregar(nombre, tema, subtema, "desde-cero", dif, enunciado,
            {"inicial": d(inicial), "solucion": solucion, "requiere": requiere,
             "salidaEsperada": salida, "casos": casos_ok}, uso)


# ---------------------------------------------------------------- variables
arrastre("Ficha de estudiante", "variables", "Asignación", 1,
         "Completa el programa para que guarde los datos de una estudiante y muestre su ficha en una línea.",
         '''
         nombre = {{"Antonia"}}
         edad = {{19}}
         promedio = 5.8
         print({{f"{nombre} tiene {edad} años y promedio {promedio}"}})
         ''', ["Antonia", "edad == 19"])
explicacion("Boleta con IVA", "variables", "Tipos numéricos", 1,
            "Un cálculo de boleta con el impuesto incluido, explicado línea por línea.",
            [("neto = 12000", "Asigna el entero 12000 a la variable neto, el precio sin impuesto"),
             ("iva = neto * 0.19", "Multiplica el neto por 0.19 para calcular el impuesto; el resultado es un decimal (float)"),
             ("total = round(neto + iva)", "Suma neto e iva y redondea el resultado a un entero"),
             ('print("Total:", total)', "Muestra en pantalla el texto Total: seguido del valor de total")])
desde_cero("Conversor de temperatura", "variables", "Conversión de tipos", 1,
           "El sensor entrega la temperatura como texto. Convierte \"25\" a número, pásala a Fahrenheit (C × 9 / 5 + 32) y muestra el resultado.",
           '''
           lectura = "25"
           # Convierte la lectura y calcula los grados Fahrenheit
           ''',
           '''
           lectura = "25"
           celsius = float(lectura)
           fahrenheit = celsius * 9 / 5 + 32
           print(fahrenheit)
           ''', ["conversion", "print"])

# ------------------------------------------------------------ condicionales
arrastre("Aprobado o reprobado", "condicionales", "if / else", 1,
         "En Chile se aprueba con nota 4.0 o superior. Completa la condición y las ramas.",
         '''
         nota = 4.0
         {{if}} nota {{>=}} 4.0:
             print("Aprobado")
         {{else}}:
             print("Reprobado")
         ''', ["elif", "<=", "while"])
explicacion("Tarifa del metro", "condicionales", "elif", 2,
            "Así decide un programa la tarifa según la hora del día.",
            [("hora = 8", "Guarda la hora 8 en la variable hora"),
             ("if 7 <= hora < 9:", "Comprueba si la hora está entre las 7 y antes de las 9, el horario punta"),
             ("    tarifa = 870", "Si la condición es verdadera, asigna la tarifa punta de 870"),
             ("elif hora < 7:", "Si la primera condición fue falsa, comprueba si la hora es menor que 7"),
             ("    tarifa = 710", "En ese caso asigna la tarifa baja de 710"),
             ("else:", "Cubre cualquier otra hora que no cumplió las condiciones anteriores"),
             ("    tarifa = 790", "Asigna la tarifa normal de 790"),
             ("print(tarifa)", "Muestra en pantalla la tarifa elegida")])
desde_cero("Año bisiesto", "condicionales", "Operadores lógicos", 2,
           "Un año es bisiesto si es divisible por 4 y no por 100, o si es divisible por 400. Escribe la función es_bisiesto(anio) y muestra el resultado para 2028.",
           '''
           def es_bisiesto(anio):
               # Devuelve True o False
               pass
           ''',
           '''
           def es_bisiesto(anio):
               if anio % 400 == 0:
                   return True
               return anio % 4 == 0 and anio % 100 != 0

           print(es_bisiesto(2028))
           ''', ["def", "return", "print"],
           ["es_bisiesto(2028)", "es_bisiesto(1900)", "es_bisiesto(2000)"])

# ------------------------------------------------------------------- bucles
arrastre("Suma de pares", "bucles", "Acumuladores", 1,
         "Completa el bucle para sumar los números pares del 1 al 10.",
         '''
         total = {{0}}
         for n in {{range(1, 11)}}:
             if n % 2 {{==}} 0:
                 total {{+=}} n
         print(total)
         ''', ["range(1, 10)", "=", "1"])
explicacion("Cuenta regresiva", "bucles", "while", 1,
            "Observa cómo avanza y cuándo termina este bucle.",
            [("segundos = 3", "Asigna 3 a la variable segundos, el punto de partida del contador"),
             ("while segundos > 0:", "Repite el bloque mientras segundos sea mayor que cero"),
             ("    print(segundos)", "Muestra en pantalla el valor actual de segundos"),
             ("    segundos -= 1", "Resta uno al contador para que el bucle termine"),
             ('print("Despegue")', "Cuando el bucle termina, muestra el mensaje Despegue")])
desde_cero("Tabla de multiplicar", "bucles", "for y range", 1,
           "Muestra la tabla del 7, desde 7 x 1 hasta 7 x 5, con el formato «7 x 1 = 7».",
           '''
           numero = 7
           # Recorre del 1 al 5
           ''',
           '''
           numero = 7
           for i in range(1, 6):
               print(f"{numero} x {i} = {numero * i}")
           ''', ["for", "print"])

# ---------------------------------------------------------------- funciones
arrastre("Función con descuento", "funciones", "Valores por defecto", 2,
         "Completa una función que aplique un descuento, de 10 % si no se indica otro.",
         '''
         {{def}} aplicar_descuento(precio, {{porcentaje=10}}):
             rebaja = precio * porcentaje / 100
             {{return}} precio - rebaja

         print(aplicar_descuento({{20000}}))
         ''', ["print", "porcentaje==10", "class"])
explicacion("Factorial recursivo", "funciones", "Recursión", 3,
            "La función se llama a sí misma. Fíjate en qué momento se detiene.",
            [("def factorial(n):", "Define la función factorial, que recibe el parámetro n"),
             ("    if n <= 1:", "Comprueba el caso base: si n es menor o igual a uno"),
             ("        return 1", "En el caso base devuelve 1 y detiene la recursión"),
             ("    return n * factorial(n - 1)", "Devuelve n multiplicado por el factorial de n menos uno, llamando a la misma función"),
             ("print(factorial(5))", "Llama a la función con 5 y muestra el resultado en pantalla")])
desde_cero("Promedio de notas", "funciones", "return", 1,
           "Escribe la función promedio(notas), que recibe una lista y devuelve el promedio redondeado a un decimal. Muestra el promedio de [5.5, 6.2, 4.8].",
           '''
           def promedio(notas):
               pass
           ''',
           '''
           def promedio(notas):
               return round(sum(notas) / len(notas), 1)

           print(promedio([5.5, 6.2, 4.8]))
           ''', ["def", "return", "print"],
           ["promedio([5.5, 6.2, 4.8])", "promedio([7.0])", "promedio([1.0, 7.0])"])

# -------------------------------------------------------------- estructuras
arrastre("Contador de palabras", "estructuras", "Diccionarios", 2,
         "Completa el programa que cuenta cuántas veces aparece cada palabra.",
         '''
         texto = "sol mar sol cielo mar sol"
         conteo = {{dict()}}
         for palabra in texto.{{split()}}:
             conteo[palabra] = conteo.{{get(palabra, 0)}} + 1
         print(conteo)
         ''', ["list()", "join()", "get(0, palabra)"])
explicacion("Filtro de aprobados", "estructuras", "Comprensiones", 2,
            "Así se construye una lista nueva a partir de otra.",
            [("notas = [3.5, 6.1, 4.0, 2.9]", "Crea una lista con cuatro notas"),
             ("aprobadas = [n for n in notas if n >= 4.0]", "Crea una nueva lista por comprensión solo con las notas mayores o iguales a 4.0"),
             ("aprobadas.sort(reverse=True)", "Ordena la lista de mayor a menor"),
             ("print(aprobadas)", "Muestra en pantalla la lista de aprobadas ordenada")])
desde_cero("Inventario de bodega", "estructuras", "Diccionarios", 2,
           "Con el diccionario inventario, muestra el nombre de cada producto con menos de 5 unidades, uno por línea.",
           '''
           inventario = {"teclado": 12, "mouse": 3, "monitor": 7, "cable": 1}
           ''',
           '''
           inventario = {"teclado": 12, "mouse": 3, "monitor": 7, "cable": 1}
           for producto, unidades in inventario.items():
               if unidades < 5:
                   print(producto)
           ''', ["for", "if", "print"])

# ---------------------------------------------------------------------- poo
arrastre("Clase Mascota", "poo", "Clases y objetos", 2,
         "Completa la clase para que cada mascota guarde su nombre y se presente.",
         '''
         {{class}} Mascota:
             def {{__init__}}(self, nombre):
                 {{self.nombre}} = nombre

             def presentarse(self):
                 return f"Soy {self.nombre}"

         print({{Mascota("Kira")}}.presentarse())
         ''', ["def", "init", "nombre", "Mascota.Kira"])
explicacion("Cuenta bancaria", "poo", "Métodos", 2,
            "El papel de cada línea en una clase con atributos y métodos.",
            [("class Cuenta:", "Define la clase Cuenta, el molde para crear objetos"),
             ("    def __init__(self, saldo):", "Define el constructor, que recibe el saldo inicial al crear el objeto"),
             ("        self.saldo = saldo", "Guarda el saldo como atributo del objeto"),
             ("    def depositar(self, monto):", "Define el método depositar, que recibe un monto"),
             ("        self.saldo += monto", "Suma el monto al saldo del objeto"),
             ("cuenta = Cuenta(1000)", "Crea un objeto Cuenta con saldo inicial 1000"),
             ("cuenta.depositar(500)", "Llama al método depositar para sumar 500 al saldo"),
             ("print(cuenta.saldo)", "Muestra en pantalla el saldo final de la cuenta")])
desde_cero("Figuras con herencia", "poo", "Herencia", 3,
           "Crea la clase Figura con un método area() que devuelva 0. Luego crea Rectangulo, que herede de Figura, reciba ancho y alto, y calcule su área. Muestra el área de un rectángulo de 4 por 3.",
           '''
           class Figura:
               def area(self):
                   return 0

           # Crea Rectangulo a partir de Figura
           ''',
           '''
           class Figura:
               def area(self):
                   return 0

           class Rectangulo(Figura):
               def __init__(self, ancho, alto):
                   self.ancho = ancho
                   self.alto = alto

               def area(self):
                   return self.ancho * self.alto

           print(Rectangulo(4, 3).area())
           ''', ["class", "herencia", "def", "return", "print"],
           ["Rectangulo(4, 3).area()", "Rectangulo(10, 2).area()", "Figura().area()"])

# ----------------------------------------------------------------- archivos
arrastre("División segura", "archivos", "try / except", 2,
         "Completa el manejo del error para que el programa no se detenga al dividir por cero.",
         '''
         {{try}}:
             resultado = 10 / 0
         {{except}} {{ZeroDivisionError}}:
             resultado = None
         print("Resultado:", resultado)
         ''', ["catch", "ValueError", "if"])
explicacion("Validar edad", "archivos", "raise", 2,
            "Así se lanza un error y se captura sin detener el programa.",
            [("def validar(edad):", "Define la función validar, que recibe la edad"),
             ("    if edad < 0:", "Comprueba si la edad es menor que cero, un valor negativo"),
             ('        raise ValueError("Edad inválida")', "Lanza un error ValueError con un mensaje"),
             ("    return edad", "Si la edad es válida, la devuelve"),
             ("try:", "Abre un bloque donde puede ocurrir un error"),
             ("    validar(-3)", "Llama a la función validar con un número negativo"),
             ("except ValueError as error:", "Captura el error ValueError y lo guarda en la variable error"),
             ("    print(error)", "Muestra en pantalla el mensaje del error")])
desde_cero("Convertir con cuidado", "archivos", "try / except", 2,
           "Escribe a_entero(texto), que convierta un texto a entero y devuelva 0 si no es posible. Muestra el resultado de \"42\" y de \"hola\".",
           '''
           def a_entero(texto):
               pass
           ''',
           '''
           def a_entero(texto):
               try:
                   return int(texto)
               except ValueError:
                   return 0

           print(a_entero("42"))
           print(a_entero("hola"))
           ''', ["def", "try", "return", "print"],
           ['a_entero("42")', 'a_entero("hola")', 'a_entero("-7")'])

# ------------------------------------------------- controles y solemnes
arrastre("Control: buscar el mayor", "bucles", "for y range", 2,
         "Completa el recorrido para encontrar el número mayor sin usar max().",
         '''
         numeros = [8, 23, 15, 4]
         mayor = {{numeros[0]}}
         for n in {{numeros}}:
             {{if n > mayor}}:
                 mayor = {{n}}
         print(mayor)
         ''', ["if n < mayor", "0", "mayor"], uso="control")
desde_cero("Control: contar vocales", "bucles", "Acumuladores", 2,
           "Escribe contar_vocales(texto), que devuelva cuántas vocales hay. Muestra el resultado de \"programacion\".",
           '''
           def contar_vocales(texto):
               pass
           ''',
           '''
           def contar_vocales(texto):
               total = 0
               for letra in texto:
                   if letra in "aeiou":
                       total += 1
               return total

           print(contar_vocales("programacion"))
           ''', ["def", "for", "return", "print"],
           ['contar_vocales("programacion")', 'contar_vocales("xyz")'], uso="control")
arrastre("Solemne: ranking de puntajes", "estructuras", "Diccionarios", 3,
         "Completa el programa para mostrar a la persona con el puntaje más alto.",
         '''
         puntajes = {"Ana": 82, "Luis": 95}
         mejor = None
         for nombre, puntos in {{puntajes.items()}}:
             if mejor is None or {{puntos > puntajes[mejor]}}:
                 mejor = {{nombre}}
         print(mejor, {{puntajes[mejor]}})
         ''', ["puntajes.keys()", "puntos < puntajes[mejor]", "puntos", "mejor[puntajes]"], uso="solemne")
desde_cero("Solemne: carrito de compras", "poo", "Métodos", 3,
           "Crea la clase Carrito con los métodos agregar(nombre, precio) y total(). Agrega «pan» a 1500 y «leche» a 1200, y muestra el total.",
           '''
           class Carrito:
               pass
           ''',
           '''
           class Carrito:
               def __init__(self):
                   self.items = []

               def agregar(self, nombre, precio):
                   self.items.append((nombre, precio))

               def total(self):
                   return sum(precio for _, precio in self.items)

           carrito = Carrito()
           carrito.agregar("pan", 1500)
           carrito.agregar("leche", 1200)
           print(carrito.total())
           ''', ["class", "def", "return", "print"], uso="solemne")

# ------------------------------------------------- generados por el modelo #1
# tools/generar_con_ia.py los crea; aquí se vuelven a ejecutar como los demás.
GENERADOS = Path(__file__).resolve().parent / "ejercicios_ia.json"
for g in json.loads(GENERADOS.read_text(encoding="utf-8")) if GENERADOS.exists() else []:
    c = g["contenido"]
    base = (g["nombre"], g["tema"], g["subtema"], g["dificultad"], g["enunciado"])
    if g["tipo"] == "arrastre":
        arrastre(*base, c["codigo"], c["distractores"], uso=g["uso"])
    elif g["tipo"] == "explicacion":
        explicacion(*base, [(l["codigo"], l["explicacion"]) for l in c["lineas"]], uso=g["uso"])
    else:
        desde_cero(*base, c["inicial"], c["solucion"], c["requiere"], [x["entrada"] for x in c["casos"]], uso=g["uso"])

# -------------------------------------------------------------- estudiantes
NOMBRES = [
    ("Martina Rojas", 1385), ("Benjamín Soto", 1612), ("Catalina Muñoz", 1574),
    ("Vicente Araya", 1498), ("Florencia Díaz", 1463), ("Matías Contreras", 1421),
    ("Isidora Fuentes", 1342), ("Tomás Herrera", 1296), ("Javiera Castillo", 1258),
    ("Diego Sepúlveda", 1204), ("Antonia Vergara", 1147), ("Joaquín Pizarro", 1083),
    ("Emilia Tapia", 1035), ("Agustín Morales", 968),
    ("Renata Cáceres", 1536), ("Cristóbal Leiva", 1377), ("Amanda Riquelme", 1311), ("Ignacio Bravo", 1229),
    ("Sofía Navarro", 1452), ("Lucas Espinoza", 1168), ("Josefa Molina", 1405), ("Gabriel Ortiz", 1092),
    ("Trinidad Vega", 1273), ("Bastián Reyes", 1016),
]
PROFESORES = [
    {"id": "prof-01", "nombre": "Camila Reyes", "correo": "profesor@codequest.cl", "departamento": "Informática", "oficina": "Oficina 402"},
    {"id": "prof-02", "nombre": "Rodrigo Salas", "correo": "rsalas@codequest.cl", "departamento": "Informática", "oficina": "Oficina 407"},
    {"id": "prof-03", "nombre": "Paula Méndez", "correo": "pmendez@codequest.cl", "departamento": "Ciencia de Datos", "oficina": "Oficina 315"},
]
SECCIONES = [
    {"id": "sec-1", "nombre": "Sección 1", "horario": "Lunes y miércoles, 10:00", "sala": "Laboratorio 2", "profesorId": "prof-01"},
    {"id": "sec-2", "nombre": "Sección 2", "horario": "Martes y jueves, 14:30", "sala": "Laboratorio 3", "profesorId": "prof-01"},
    {"id": "sec-3", "nombre": "Sección 3", "horario": "Martes y jueves, 10:00", "sala": "Sala 210", "profesorId": "prof-02"},
    {"id": "sec-4", "nombre": "Sección 4", "horario": "Viernes, 08:30", "sala": "Laboratorio 1", "profesorId": "prof-03"},
]
# Reparto fijo: 8, 7, 5 y 4 estudiantes
REPARTO = [1, 1, 2, 1, 2, 3, 1, 2, 1, 2, 1, 2, 3, 1, 2, 3, 1, 4, 3, 2, 4, 3, 4, 4]
EVALUACIONES = [("Control 1", "2026-09-25"), ("Solemne 1", "2026-10-16"),
                ("Control 2", "2026-11-13"), ("Solemne 2", "2026-12-04")]
SEMANAS = [(date(2026, 10, 5) + timedelta(weeks=i)).isoformat() for i in range(10)]

estudiantes, intentos = [], []
for i, (nombre, elo) in enumerate(NOMBRES, 1):
    base = 2.9 + (elo - 950) / 662 * 3.4
    notas = [{"evaluacion": ev, "fecha": f,
              "nota": round(min(7.0, max(1.5, base + rnd.uniform(-0.7, 0.7) + k * 0.1)), 1)}
             for k, (ev, f) in enumerate(EVALUACIONES)]
    inicio = 1000 + (elo - 1000) * 0.25
    historial = [{"fecha": s, "elo": round(inicio + (elo - inicio) * k / 9 + (rnd.uniform(-22, 22) if 0 < k < 9 else 0))}
                 for k, s in enumerate(SEMANAS)]
    estudiantes.append({"id": f"est-{i:02d}", "nombre": nombre, "seccionId": f"sec-{REPARTO[i - 1]}",
                        "elo": elo, "notas": notas, "historialElo": historial})
    for ej in EJERCICIOS:
        if ej["uso"] != "clase" or rnd.random() > (0.45 if i == 1 else 0.75):
            continue
        habilidad = (elo - ej["elo"]) / 400
        tipo_seg = {"arrastre": 110, "explicacion": 260, "desde-cero": 420}[ej["tipo"]]
        n = max(1, min(7, round(rnd.gauss(2.2 - habilidad, 0.9))))
        if ej["tipo"] == "explicacion":
            n = 1  # se estudia, no se responde
        intentos.append({"id": f"int-{len(intentos) + 1:03d}", "estudianteId": f"est-{i:02d}",
                         "ejercicioId": ej["id"], "intentos": n,
                         "segundos": round(tipo_seg * (0.7 + 0.35 * ej["dificultad"]) * rnd.uniform(0.7, 1.35) * (1 - habilidad * 0.25)),
                         "resuelto": n < 7,
                         "fecha": (date(2026, 10, 5) + timedelta(days=rnd.randrange(70))).isoformat()})

USUARIOS = [
    {"id": "prof-01", "correo": "profesor@codequest.cl", "clave": "prof123", "rol": "profesor", "nombre": "Camila Reyes"},
    {"id": "est-01", "correo": "alumno@codequest.cl", "clave": "alum123", "rol": "estudiante", "nombre": "Martina Rojas"},
]

por_nombre = {e["nombre"]: e["id"] for e in EJERCICIOS}
TESTS = [
    {"id": "PY-CONTROL-3", "clave": "bucles27", "nombre": "Control 3: bucles", "creado": "2026-12-14",
     "ejercicios": [por_nombre["Control: buscar el mayor"], por_nombre["Control: contar vocales"]]},
    {"id": "PY-SOLEMNE-3", "clave": "objetos27", "nombre": "Solemne 3: estructuras y objetos", "creado": "2026-12-21",
     "ejercicios": [por_nombre["Solemne: ranking de puntajes"], por_nombre["Solemne: carrito de compras"]]},
]

# --------------------------------------------------------------- documentos
APUNTES = {
    "guia-variables.pdf": ("Guía 1: variables y tipos", "variables", "2026-09-08", [
        "Una variable es un nombre que apunta a un valor.",
        "Se crea con el signo igual: edad = 19",
        "", "Tipos básicos", "int: números enteros, como 42",
        "float: números decimales, como 3.14", "str: texto entre comillas, como \"hola\"",
        "bool: True o False", "", "Convertir tipos",
        "int(\"42\") devuelve 42. float(\"2.5\") devuelve 2.5. str(10) devuelve \"10\".",
        "", "Para practicar", "1. Crea una variable con tu nombre y muéstrala con print().",
        "2. Convierte \"15\" a entero y súmale 5."]),
    "clase-funciones.pdf": ("Clase 7: funciones", "funciones", "2026-10-13", [
        "Una función agrupa instrucciones bajo un nombre.",
        "Se define con def y entrega su resultado con return.", "",
        "def saludar(nombre):", "    return \"Hola, \" + nombre", "",
        "Parámetros por defecto", "def potencia(base, exponente=2):", "    return base ** exponente",
        "", "Error frecuente", "Si olvidas return, la función devuelve None."]),
    "guia-condicionales-bucles.docx": ("Guía 2: condicionales y bucles", "bucles", "2026-09-28", [
        "Condicionales", "Python evalúa las condiciones de arriba hacia abajo y ejecuta solo la primera rama verdadera.",
        "Bucle for", "Úsalo cuando sabes cuántas veces vas a repetir. range(1, 6) entrega 1, 2, 3, 4 y 5.",
        "Bucle while", "Úsalo cuando la repetición depende de una condición. Asegúrate de que la condición llegue a ser falsa.",
        "Para practicar", "Escribe un programa que muestre los múltiplos de 3 entre 1 y 30."]),
    "resumen-estructuras.txt": ("Resumen de estructuras de datos", "estructuras", "2026-11-03", [
        "RESUMEN DE ESTRUCTURAS DE DATOS", "", "Lista        [1, 2, 3]        ordenada, se puede modificar",
        "Tupla        (1, 2, 3)        ordenada, no se puede modificar",
        "Diccionario  {\"a\": 1}         pares clave-valor", "Conjunto     {1, 2, 3}        sin repetidos ni orden", "",
        "Listas:        append(), pop(), sort(), len(lista)",
        "Diccionarios:  get(), keys(), values(), items()"]),
    "ejemplo-clases.py": ("Código de ejemplo: clases y herencia", "poo", "2026-11-17", [
        "class Animal:", "    def __init__(self, nombre):", "        self.nombre = nombre", "",
        "    def sonido(self):", "        return \"...\"", "", "", "class Perro(Animal):",
        "    def sonido(self):", "        return \"Guau\"", "", "",
        "for animal in [Animal(\"Genérico\"), Perro(\"Kira\")]:", "    print(animal.nombre, \"dice\", animal.sonido())"]),
    "pauta-excepciones.txt": ("Pauta: manejo de excepciones", "archivos", "2026-11-30", [
        "MANEJO DE EXCEPCIONES", "", "try:", "    numero = int(texto)", "except ValueError:",
        "    print(\"Eso no es un número entero\")", "", "Captura siempre el error más específico posible.",
        "Evita usar except sin indicar el tipo de error.", "",
        "Para archivos usa with: cierra el archivo aunque ocurra un error."]),
}


def crear_pdf(titulo, lineas):
    def txt(s):
        return s.replace("\\", r"\\").replace("(", r"\(").replace(")", r"\)").encode("cp1252")
    cuerpo = b"BT /F2 20 Tf 60 770 Td (" + txt(titulo) + b") Tj /F1 11.5 Tf 0 -34 Td 19 TL\n"
    cuerpo += b"".join(b"(" + txt(l) + b") Tj T*\n" for l in lineas) + b"ET"
    objs = [b"<</Type/Catalog/Pages 2 0 R>>", b"<</Type/Pages/Kids[3 0 R]/Count 1>>",
            b"<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R/F2 6 0 R>>>>>>",
            b"<</Length %d>>stream\n" % len(cuerpo) + cuerpo + b"\nendstream",
            b"<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>",
            b"<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>"]
    out, pos = b"%PDF-1.4\n", []
    for n, o in enumerate(objs, 1):
        pos.append(len(out))
        out += b"%d 0 obj" % n + o + b"endobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1)
    out += b"".join(b"%010d 00000 n \n" % p for p in pos)
    return out + b"trailer<</Size %d/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF" % (len(objs) + 1, xref)


def escribir_docx(ruta, titulo, lineas):
    p = lambda t, b=False: f'<w:p><w:r>{"<w:rPr><w:b/><w:sz w:val=%s/></w:rPr>" % chr(34).join(["", "32", ""]) if b else ""}<w:t xml:space="preserve">{escape(t)}</w:t></w:r></w:p>'
    doc = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
           + p(titulo, True) + "".join(p(l, i % 2 == 0) for i, l in enumerate(lineas)) + "</w:body></w:document>")
    with zipfile.ZipFile(ruta, "w", zipfile.ZIP_DEFLATED) as z:
        for nombre, xml in {
            "[Content_Types].xml": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
            "_rels/.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
            "word/document.xml": doc}.items():
            z.writestr(zipfile.ZipInfo(nombre, (2026, 9, 1, 0, 0, 0)), xml)


(DATA / "docs").mkdir(parents=True, exist_ok=True)
documentos = []
for n, (archivo, (titulo, tema, fecha, lineas)) in enumerate(APUNTES.items(), 1):
    ruta = DATA / "docs" / archivo
    if archivo.endswith(".pdf"):
        ruta.write_bytes(crear_pdf(titulo, lineas))
    elif archivo.endswith(".docx"):
        escribir_docx(ruta, titulo, lineas)
    else:
        ruta.write_text("\n".join(lineas) + "\n", encoding="utf-8")
    documentos.append({"id": f"doc-{n:02d}", "titulo": titulo, "archivo": archivo, "tema": tema,
                       "extension": archivo.rsplit(".", 1)[1], "bytes": ruta.stat().st_size,
                       "fecha": fecha, "url": f"data/docs/{archivo}"})

for nombre, datos in {
    "usuarios": USUARIOS,
    "ontologia": [{"id": i, "nombre": n, "descripcion": ds, "subtemas": s} for i, n, ds, s in ONTOLOGIA],
    "ejercicios": EJERCICIOS, "tests": TESTS, "documentos": documentos,
    "profesores": PROFESORES, "secciones": SECCIONES, "estudiantes": estudiantes, "intentos": intentos, "entregas": [],
}.items():
    (DATA / f"{nombre}.json").write_text(json.dumps(datos, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{nombre:12} {len(datos)}")
