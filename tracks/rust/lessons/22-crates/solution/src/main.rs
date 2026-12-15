fn main() {
    let rolls = dice::roll_many(5);
    let total: u32 = rolls.iter().map(|&r| r as u32).sum();
    println!("You rolled {rolls:?}: {total} in all.");
}
