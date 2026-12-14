#[derive(Debug, PartialEq)]
pub enum Shape {
    Circle { radius: f64 },
    Rectangle { width: f64, height: f64 },
    Point,
}

impl Shape {
    /// The shape's area.
    pub fn area(&self) -> f64 {
        todo!()
    }

    /// "circle", "rectangle" or "point".
    pub fn name(&self) -> &'static str {
        todo!()
    }
}

#[derive(Debug)]
pub struct Counter {
    count: u32,
}

impl Counter {
    /// A counter at 0.
    pub fn new() -> Counter {
        todo!()
    }

    /// Adds one.
    pub fn increment(&mut self) {
        todo!()
    }

    /// The count so far.
    pub fn count(&self) -> u32 {
        todo!()
    }
}
