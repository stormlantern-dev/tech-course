#[derive(Debug, Clone, PartialEq)]
pub struct Rectangle {
    pub width: f64,
    pub height: f64,
}

impl Rectangle {
    /// A rectangle with this width and height.
    pub fn new(width: f64, height: f64) -> Self {
        todo!()
    }

    /// Width times height.
    pub fn area(&self) -> f64 {
        todo!()
    }

    /// True when `other` fits inside: `self` is strictly wider and strictly taller.
    pub fn can_hold(&self, other: &Rectangle) -> bool {
        todo!()
    }

    /// This rectangle with both sides multiplied by `factor`. Consumes `self`.
    pub fn scaled(self, factor: f64) -> Rectangle {
        todo!()
    }
}

#[derive(Debug)]
pub struct Counter {
    count: u32,
}

impl Counter {
    /// A counter at 0.
    pub fn new() -> Self {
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
