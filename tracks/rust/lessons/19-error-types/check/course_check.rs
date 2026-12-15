use config::*;

fn parse_error(s: &str) -> std::num::ParseIntError {
    s.parse::<u32>().unwrap_err()
}

#[test]
fn displays_errors() {
    assert_eq!(ConfigError::MissingEquals("port 8080".to_string()).to_string(), "missing '=' in: port 8080");
    assert_eq!(ConfigError::EmptyKey.to_string(), "empty key");
    assert_eq!(
        ConfigError::BadNumber(parse_error("80x")).to_string(),
        "not a number: invalid digit found in string"
    );
}

#[test]
fn converts_parse_errors() {
    assert_eq!(ConfigError::from(parse_error("x")), ConfigError::BadNumber(parse_error("x")));
}

#[test]
fn parses_settings() {
    assert_eq!(parse_setting("port = 8080"), Ok(("port".to_string(), 8080)));
    assert_eq!(parse_setting("workers=4"), Ok(("workers".to_string(), 4)));
    assert_eq!(parse_setting("  max size =  10  "), Ok(("max size".to_string(), 10)));
}

#[test]
fn missing_equals() {
    assert_eq!(parse_setting("port 8080"), Err(ConfigError::MissingEquals("port 8080".to_string())));
}

#[test]
fn empty_key() {
    assert_eq!(parse_setting(" = 5"), Err(ConfigError::EmptyKey));
}

#[test]
fn bad_number() {
    assert_eq!(parse_setting("port = eighty"), Err(ConfigError::BadNumber(parse_error("eighty"))));
    assert_eq!(parse_setting("port = -1"), Err(ConfigError::BadNumber(parse_error("-1"))));
    assert_eq!(parse_setting("port ="), Err(ConfigError::BadNumber(parse_error(""))));
}

#[test]
fn sums_settings() {
    let text = "port = 8080\n\nworkers = 4\n   \ntimeout = 30\n";
    assert_eq!(sum_settings(text).ok(), Some(8114), "sum_settings of port 8080, workers 4, timeout 30");
    assert_eq!(sum_settings("").ok(), Some(0), "sum_settings(\"\") should be Ok(0)");
}

#[test]
fn sum_stops_at_the_first_error() {
    let text = "a = 1\nb 2\nc = x\n";
    match sum_settings(text) {
        Ok(n) => panic!("sum_settings({text:?}) = Ok({n}), want the error for \"b 2\""),
        Err(e) => assert_eq!(e.to_string(), "missing '=' in: b 2"),
    }
    match sum_settings("a = 1\nb = x\n") {
        Ok(n) => panic!("sum_settings with \"b = x\" = Ok({n}), want an error"),
        Err(e) => assert_eq!(e.to_string(), "not a number: invalid digit found in string"),
    }
}
