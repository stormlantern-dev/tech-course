use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Point {
    pub x: i32,
    pub y: i32,
}

impl fmt::Display for Point {
    /// Shows the point as "(x, y)".
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        todo!()
    }
}

impl From<(i32, i32)> for Point {
    /// The point (t.0, t.1).
    fn from(t: (i32, i32)) -> Self {
        todo!()
    }
}

pub trait Shape {
    /// The shape's area.
    fn area(&self) -> f64;

    /// A description, with the area to one decimal.
    fn describe(&self) -> String {
        format!("a shape with area {:.1}", self.area())
    }
}

pub struct Square {
    pub side: f64,
}

pub struct Circle {
    pub radius: f64,
}

impl Shape for Square {
    /// side × side.
    fn area(&self) -> f64 {
        todo!()
    }
}

impl Shape for Circle {
    /// π·r².
    fn area(&self) -> f64 {
        todo!()
    }

    /// "a circle with radius {radius}".
    fn describe(&self) -> String {
        todo!()
    }
}
