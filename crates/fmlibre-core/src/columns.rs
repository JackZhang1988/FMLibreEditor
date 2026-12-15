//! The columns the player and staff lists can add to those every row has: values a row holds already for the lists'
//! filters, sent to the window only for the columns it shows (see `extra` of the search commands).

use crate::details::POSITIONS;
use crate::filter::{player_attribute, staff_attribute};
use crate::players::PlayerSummary;
use crate::staff::StaffSummary;

/// A value of an added column as the window gets it: a number, or none where the game has none.
pub type ColumnValue = Option<i64>;

/// A column the player list can add, by what it shows of a row.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PlayerColumn {
    /// His full name: a text the row sends anyway, so it has no value here and is only sorted by.
    FullName,
    /// His height in centimetres.
    Height,
    /// His wage in pounds a week.
    Wage,
    /// Whether his club has put him on the transfer list, and on the loan list: 1 or 0.
    TransferListed,
    LoanListed,
    /// An attribute as the game shows it (1–20), by its place in [`PlayerSummary::attributes`].
    Attribute(usize),
    /// A position rating (1–20), by its place in [`POSITIONS`].
    Position(usize),
}

impl PlayerColumn {
    /// The column of `id`: "fullName", "height", "wage", "transferListed", "loanListed", or the key the editor's fields
    /// give an attribute or a position rating ("attribute.pace", "position.dc"); none for any other.
    pub fn parse(id: &str) -> Option<Self> {
        Some(match id {
            "fullName" => Self::FullName,
            "height" => Self::Height,
            "wage" => Self::Wage,
            "transferListed" => Self::TransferListed,
            "loanListed" => Self::LoanListed,
            _ => {
                if let Some(key) = id.strip_prefix("attribute.") {
                    Self::Attribute(player_attribute(key)?)
                } else {
                    let key = id.strip_prefix("position.")?;
                    Self::Position(POSITIONS.iter().position(|&known| known == key)?)
                }
            }
        })
    }

    /// What `p` shows in this column; none where the game has nothing for him (a rating the layout does not place, no
    /// contract), and none for the full name, a text.
    pub fn value(self, p: &PlayerSummary) -> ColumnValue {
        match self {
            Self::FullName => None,
            Self::Height => (p.height_cm > 0).then_some(i64::from(p.height_cm)),
            Self::Wage => p.wage.filter(|&wage| wage >= 0).map(i64::from),
            // A player without a contract is on no list: there is none to tell.
            Self::TransferListed => p.wage.map(|_| i64::from(p.transfer_listed)),
            Self::LoanListed => p.wage.map(|_| i64::from(p.loan_listed)),
            Self::Attribute(at) => rating(p.attributes.get(at).copied()),
            Self::Position(at) => rating(p.position_ratings.get(at).copied()),
        }
    }
}

/// A column the staff list can add, by what it shows of a row.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum StaffColumn {
    /// The full name: a text the row sends anyway, so it has no value here and is only sorted by.
    FullName,
    /// When the contract ends, as the number `FmDate::to_number` makes of it (20270630), which the window reads back.
    ContractExpires,
    /// An attribute as the game shows it (1–20), by its place in [`StaffSummary::attributes`].
    Attribute(usize),
}

impl StaffColumn {
    /// The column of `id`: "fullName", "contractExpires", or the key the editor's fields give a staff attribute
    /// ("attribute.tactical"); none for any other.
    pub fn parse(id: &str) -> Option<Self> {
        Some(match id {
            "fullName" => Self::FullName,
            "contractExpires" => Self::ContractExpires,
            _ => Self::Attribute(staff_attribute(id.strip_prefix("attribute.")?)?),
        })
    }

    /// What `s` shows in this column; none where the game has nothing, and none for the full name, a text.
    pub fn value(self, s: &StaffSummary) -> ColumnValue {
        match self {
            Self::FullName => None,
            Self::ContractExpires => s.contract_expires.map(|date| date.to_number()),
            Self::Attribute(at) => rating(s.attributes.get(at).copied()),
        }
    }
}

/// A rating (1–20) as a value; 0 is one the game's layout does not place.
fn rating(value: Option<u8>) -> ColumnValue {
    value.filter(|&value| value > 0).map(i64::from)
}

/// The values of the added columns `ids` for each of `rows`, one per id in the order asked; an id no column has gives
/// none in every row.
pub fn player_extra(rows: &[PlayerSummary], ids: &[String]) -> Vec<Vec<ColumnValue>> {
    let columns: Vec<Option<PlayerColumn>> = ids.iter().map(|id| PlayerColumn::parse(id)).collect();
    rows.iter().map(|row| columns.iter().map(|column| column.and_then(|column| column.value(row))).collect()).collect()
}

/// The same for the staff list.
pub fn staff_extra(rows: &[StaffSummary], ids: &[String]) -> Vec<Vec<ColumnValue>> {
    let columns: Vec<Option<StaffColumn>> = ids.iter().map(|id| StaffColumn::parse(id)).collect();
    rows.iter().map(|row| columns.iter().map(|column| column.and_then(|column| column.value(row))).collect()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::date::FmDate;
    use crate::details::ATTRIBUTE_GROUPS;
    use crate::filter::attribute_keys;
    use crate::staff::STAFF_ATTRIBUTE_GROUPS;

    /// A player whose every attribute is 1 but pace 17, with a rating of 18 at DC.
    fn player() -> PlayerSummary {
        let mut attributes: Vec<u8> = attribute_keys(ATTRIBUTE_GROUPS).map(|_| 1).collect();
        attributes[player_attribute("pace").unwrap()] = 17;
        attributes[player_attribute("left_foot").unwrap()] = 0;
        let mut position_ratings = [1; 15];
        position_ratings[3] = 18;
        PlayerSummary {
            attributes,
            position_ratings,
            height_cm: 188,
            wage: Some(45_000),
            transfer_listed: true,
            ..PlayerSummary::test(7, "Virgil")
        }
    }

    fn ids(ids: &[&str]) -> Vec<String> {
        ids.iter().map(|&id| id.to_owned()).collect()
    }

    #[test]
    fn a_players_added_columns_hold_what_his_row_does() {
        let asked = ids(&[
            "attribute.pace",
            "position.dc",
            "height",
            "wage",
            "transferListed",
            "loanListed",
            "attribute.left_foot",
            "fullName",
            "attribute.nothing",
            "position.xx",
            "uid",
        ]);
        let values = player_extra(&[player()], &asked);
        assert_eq!(
            values,
            [vec![Some(17), Some(18), Some(188), Some(45_000), Some(1), Some(0), None, None, None, None, None]]
        );
    }

    #[test]
    fn a_player_without_a_contract_has_no_wage_and_no_listing() {
        let free = PlayerSummary { wage: None, height_cm: 0, ..player() };
        let values = player_extra(&[free], &ids(&["wage", "transferListed", "loanListed", "height"]));
        assert_eq!(values, [vec![None, None, None, None]]);
    }

    #[test]
    fn no_columns_asked_gives_an_empty_line_per_row() {
        assert_eq!(player_extra(&[player(), player()], &[]), [Vec::<ColumnValue>::new(), Vec::new()]);
    }

    #[test]
    fn a_member_of_staffs_added_columns_hold_what_the_row_does() {
        let mut attributes: Vec<u8> = attribute_keys(STAFF_ATTRIBUTE_GROUPS).map(|_| 5).collect();
        attributes[staff_attribute("tactical").unwrap()] = 19;
        let coach = StaffSummary {
            uid: 3,
            name: "Coach".to_owned(),
            full_name: None,
            date_of_birth: None,
            age: Some(50),
            nation: None,
            nation_uid: None,
            nation_address: 0,
            club: None,
            club_uid: None,
            job: Some(2),
            current_ability: 120,
            potential_ability: 130,
            is_human: false,
            attributes,
            contract_expires: Some(FmDate { year: 2027, month: 6, day: 30 }),
            woman: None,
            address: 0,
            shift: 0,
        };
        let asked =
            ids(&["attribute.tactical", "attribute.attacking", "contractExpires", "fullName", "attribute.pace"]);
        assert_eq!(staff_extra(&[coach], &asked), [vec![Some(19), Some(5), Some(20_270_630), None, None]]);
    }
}
