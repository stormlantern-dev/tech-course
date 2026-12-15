#[derive(Debug, PartialEq)]
pub enum Shape {
    Circle { radius: f64 },
    Rectangle { width: f64, height: f64 },
    Point,
}

impl Shape {
    /// The shape's area: π·r² for a circle, width × height for a rectangle, 0.0 for a point.
    pub fn area(&self) -> f64 {
        match self {
            Shape::Circle { radius } => std::f64::consts::PI * *radius * *radius,
            Shape::Rectangle { width, height } => *width * *height,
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

/// "negative" below 0, "zero" for 0, "small" for 1 to 9, "large" from 10 up.
pub fn classify(n: i32) -> &'static str {
    match n {
        0 => "zero",
        1..=9 => "small",
        x if x < 0 => "negative",
        _ => "large",
    }
}
