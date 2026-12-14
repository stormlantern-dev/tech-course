use serde::{Deserialize, Serialize};

#[derive(Debug, PartialEq, Serialize, Deserialize)]
pub struct Lesson {
    pub title: String,
    pub minutes: u32,
    pub done: bool,
}

/// The lesson as JSON.
pub fn to_json(lesson: &Lesson) -> String {
    serde_json::to_string(lesson).unwrap()
}

/// A lesson from JSON.
pub fn from_json(text: &str) -> Result<Lesson, serde_json::Error> {
    serde_json::from_str(text)
}
