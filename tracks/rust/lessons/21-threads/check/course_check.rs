use threads::*;

#[test]
fn sums_in_parts() {
    let values: Vec<u64> = (1..=100).collect();
    assert_eq!(parallel_sum(&values, 4), 5050, "parallel_sum(1..=100, 4 parts)");
    assert_eq!(parallel_sum(&values, 3), 5050, "parallel_sum(1..=100, 3 parts): 100 does not divide by 3");
}

#[test]
fn sums_in_one_part() {
    assert_eq!(parallel_sum(&[5, 6, 7], 1), 18, "parallel_sum(&[5, 6, 7], 1)");
}

#[test]
fn more_parts_than_values() {
    assert_eq!(parallel_sum(&[5, 6, 7], 8), 18, "parallel_sum(&[5, 6, 7], 8)");
}

#[test]
fn sums_nothing() {
    assert_eq!(parallel_sum(&[], 4), 0, "parallel_sum(&[], 4)");
}

#[test]
fn squares_in_order() {
    assert_eq!(squares(5), vec![1, 4, 9, 16, 25]);
    assert_eq!(squares(1), vec![1]);
}

#[test]
fn no_squares() {
    assert_eq!(squares(0), Vec::<u32>::new(), "squares(0) should be empty");
}

#[test]
fn counts_together() {
    assert_eq!(count_together(4, 500), 2000, "count_together(4, 500)");
    assert_eq!(count_together(1, 10), 10, "count_together(1, 10)");
}

#[test]
fn counts_nothing() {
    assert_eq!(count_together(0, 5), 0, "count_together(0, 5)");
    assert_eq!(count_together(3, 0), 0, "count_together(3, 0)");
}
