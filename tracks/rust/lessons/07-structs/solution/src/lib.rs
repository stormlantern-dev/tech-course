#[derive(Debug, Clone, PartialEq)]
pub struct Rectangle {
    pub width: f64,
    pub height: f64,
}

impl Rectangle {
    /// A rectangle with this width and height.
    pub fn new(width: f64, height: f64) -> Self {
        Self { width, height }
    }

    /// Width times height.
    pub fn area(&self) -> f64 {
        self.width * self.height
    }

    /// True when `other` fits inside: `self` is strictly wider and strictly taller.
    pub fn can_hold(&self, other: &Rectangle) -> bool {
        self.width > other.width && self.height > other.height
    }

    /// This rectangle with both sides multiplied by `factor`. Consumes `self`.
    pub fn scaled(self, factor: f64) -> Rectangle {
        Rectangle {
            width: self.width * factor,
            height: self.height * factor,
        }
    }
}

#[derive(Debug)]
pub struct Counter {
    count: u32,
}

impl Counter {
    /// A counter at 0.
    pub fn new() -> Self {
        Self { count: 0 }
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
