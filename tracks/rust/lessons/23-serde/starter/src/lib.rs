use serde::{Deserialize, Serialize};

#[derive(Debug, PartialEq)]
pub struct Lesson {
    pub title: String,
    pub minutes: u32,
    pub done: bool,
    pub tags: Vec<String>,
    pub note: Option<String>,
}

/// The lesson as JSON.
pub fn to_json(lesson: &Lesson) -> String {
    todo!()
}

/// A lesson from JSON.
pub fn from_json(text: &str) -> Result<Lesson, serde_json::Error> {
    todo!()
}

/// The sum of the minutes of a JSON array of lessons.
pub fn total_minutes(text: &str) -> Result<u32, serde_json::Error> {
    todo!()
}
