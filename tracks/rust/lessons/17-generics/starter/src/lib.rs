/// The largest value, or `None` for an empty slice.
pub fn largest<T: PartialOrd + Copy>(values: &[T]) -> Option<T> {
    todo!()
}

/// A last-in, first-out stack of values of any one type.
#[derive(Debug, Default)]
pub struct Stack<T> {
    items: Vec<T>,
}

impl<T> Stack<T> {
    /// An empty stack.
    pub fn new() -> Self {
        todo!()
    }

    /// Puts `item` on top.
    pub fn push(&mut self, item: T) {
        todo!()
    }

    /// Takes the top item off, or `None` when the stack is empty.
    pub fn pop(&mut self) -> Option<T> {
        todo!()
    }

    /// The top item, without taking it off.
    pub fn peek(&self) -> Option<&T> {
        todo!()
    }

    /// How many items the stack holds.
    pub fn len(&self) -> usize {
        todo!()
    }

    /// Whether the stack holds no items.
    pub fn is_empty(&self) -> bool {
        todo!()
    }
}

pub trait Shape {
    fn area(&self) -> f64;
}

pub struct Square {
    pub side: f64,
}

pub struct Circle {
    pub radius: f64,
}

impl Shape for Square {
    fn area(&self) -> f64 {
        self.side * self.side
    }
}

impl Shape for Circle {
    fn area(&self) -> f64 {
        std::f64::consts::PI * self.radius * self.radius
    }
}

/// The sum of the areas of all shapes.
pub fn total_area(shapes: &[Box<dyn Shape>]) -> f64 {
    todo!()
}
