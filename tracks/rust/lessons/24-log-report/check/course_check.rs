use logreport::*;
use std::collections::HashMap;

const LOG: &str = "2026-12-14T10:00:00Z GET /api/users 200 12ms
2026-12-14T10:00:01Z GET /api/orders 200 250ms
2026-12-14T10:00:01Z POST /api/orders 201 40ms
this line is not a request

2026-12-14T10:00:02Z GET /api/users 200 9ms
2026-12-14T10:00:03Z GET /missing 404 3ms
2026-12-14T10:00:04Z  GET  /api/users  500  31ms
2026-12-14T10:00:05Z GET /api/orders 200 fast
2026-12-14T10:00:06Z GET /slow-too 200 250ms
";

#[test]
fn parses_a_line() {
    assert_eq!(
        parse_line("2026-12-14T10:00:00Z GET /api/users 200 12ms"),
        Ok(Entry {
            method: "GET".to_string(),
            path: "/api/users".to_string(),
            status: 200,
            millis: 12,
        })
    );
}

#[test]
fn rejects_bad_lines() {
    let cases = [
        ("GET /x 200", ParseError::FieldCount(3)),
        ("", ParseError::FieldCount(0)),
        ("t GET /x 200 5ms extra", ParseError::FieldCount(6)),
        ("t GET /x abc 5ms", ParseError::BadStatus("abc".to_string())),
        ("t GET /x 70000 5ms", ParseError::BadStatus("70000".to_string())),
        ("t GET /x 200 fast", ParseError::BadDuration("fast".to_string())),
        ("t GET /x 200 12", ParseError::BadDuration("12".to_string())),
        ("t GET /x 200 1.5ms", ParseError::BadDuration("1.5ms".to_string())),
    ];
    for (line, want) in cases {
        assert_eq!(parse_line(line), Err(want), "parse_line({line:?})");
    }
}

#[test]
fn explains_bad_lines() {
    assert_eq!(ParseError::FieldCount(3).to_string(), "expected 5 fields, got 3");
    assert_eq!(ParseError::BadStatus("abc".to_string()).to_string(), "bad status: abc");
    assert_eq!(ParseError::BadDuration("fast".to_string()).to_string(), "bad duration: fast");
}

#[test]
fn counts_requests_and_malformed_lines() {
    let r = analyze(LOG, 3);
    assert_eq!(r.requests, 7, "requests");
    assert_eq!(r.malformed, 2, "malformed lines (the empty line is not one)");
    let want: HashMap<u16, usize> = [(200, 4), (201, 1), (404, 1), (500, 1)].into_iter().collect();
    assert_eq!(r.by_status, want, "by_status");
}

#[test]
fn ranks_paths() {
    let r = analyze(LOG, 3);
    let want = vec![
        ("/api/users".to_string(), 3),
        ("/api/orders".to_string(), 2),
        ("/missing".to_string(), 1),
    ];
    assert_eq!(r.top_paths, want, "top 3 paths (ties by path)");
    assert_eq!(analyze(LOG, 10).top_paths.len(), 4, "top 10 of 4 paths");
    assert!(analyze(LOG, 0).top_paths.is_empty(), "top 0");
}

#[test]
fn finds_slowest_and_average() {
    let r = analyze(LOG, 3);
    assert_eq!(r.slowest, Some(("/api/orders".to_string(), 250)), "slowest (the first on a tie)");
    let avg = r.average_millis.expect("average_millis of 7 requests");
    assert!((avg - 595.0 / 7.0).abs() < 1e-9, "average_millis = {avg}, want {}", 595.0 / 7.0);
}

#[test]
fn an_empty_log() {
    let r = analyze("", 3);
    assert_eq!((r.requests, r.malformed), (0, 0));
    assert!(r.by_status.is_empty() && r.top_paths.is_empty());
    assert_eq!(r.slowest, None);
    assert_eq!(r.average_millis, None);
}

#[test]
fn prints_the_report() {
    let want = "requests: 7
malformed: 2
average: 85.0 ms
slowest: /api/orders (250 ms)
status 200: 4
status 201: 1
status 404: 1
status 500: 1
top paths:
  /api/users 3
  /api/orders 2";
    let got = analyze(LOG, 2).to_string();
    assert_eq!(got, want, "the report as text:\n{got}\n\nwant:\n{want}");
}

#[test]
fn prints_an_empty_report() {
    let want = "requests: 0
malformed: 0
average: -
slowest: -
top paths:";
    let got = analyze("", 2).to_string();
    assert_eq!(got, want, "the report of an empty log:\n{got}\n\nwant:\n{want}");
}
