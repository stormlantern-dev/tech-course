#[derive(Debug, PartialEq)]
pub enum Shape {
    Circle { radius: f64 },
    Rectangle { width: f64, height: f64 },
    Point,
}

impl Shape {
    /// The shape's area.
    pub fn area(&self) -> f64 {
        match self {
            Shape::Circle { radius } => std::f64::consts::PI * radius * radius,
            Shape::Rectangle { width, height } => width * height,
            Shape::Point => 0.0,
        }
    }

    /// "circle", "rectangle" or "point".
    pub fn name(&self) -> &'static str {
        match self {
            Shape::Circle { .. } => "circle",
            Shape::Rectangle { .. } => "rectangle",
            Shape::Point => "point",
        }
    }
}

#[derive(Debug)]
pub struct Counter {
    count: u32,
}

impl Counter {
    /// A counter at 0.
    pub fn new() -> Counter {
        Counter { count: 0 }
    }

    /// Adds one.
    pub fn increment(&mut self) {
        self.count += 1;
    }

    /// The count so far.
    pub fn count(&self) -> u32 {
        self.count
    }
}
