class Animal:
    def __init__(self, nombre):
        self.nombre = nombre

    def sonido(self):
        return "..."


class Perro(Animal):
    def sonido(self):
        return "Guau"


for animal in [Animal("Genérico"), Perro("Kira")]:
    print(animal.nombre, "dice", animal.sonido())
