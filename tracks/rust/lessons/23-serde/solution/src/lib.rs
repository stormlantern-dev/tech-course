use serde::{Deserialize, Serialize};

#[derive(Debug, PartialEq, Serialize, Deserialize)]
pub struct Lesson {
    pub title: String,
    pub minutes: u32,
    pub done: bool,
    pub tags: Vec<String>,
    pub note: Option<String>,
}

/// The lesson as JSON.
pub fn to_json(lesson: &Lesson) -> String {
    serde_json::to_string(lesson).expect("a Lesson always serializes")
}

/// A lesson from JSON.
pub fn from_json(text: &str) -> Result<Lesson, serde_json::Error> {
    serde_json::from_str(text)
}

/// The sum of the minutes of a JSON array of lessons.
pub fn total_minutes(text: &str) -> Result<u32, serde_json::Error> {
    let lessons: Vec<Lesson> = serde_json::from_str(text)?;
    Ok(lessons.iter().map(|l| l.minutes).sum())
}
