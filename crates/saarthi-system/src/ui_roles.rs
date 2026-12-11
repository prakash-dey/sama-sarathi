//! Normalised accessibility role -> UI Automation ControlTypeId, from `data/uia-roles.json`.

use std::collections::BTreeMap;

const ROLE_DATA: &str = include_str!("../data/uia-roles.json");

#[derive(Debug)]
pub struct UiaRoleMap {
    control_type_by_role: BTreeMap<String, i32>,
}

impl UiaRoleMap {
    pub fn from_json(text: &str) -> Result<Self, serde_json::Error> {
        Ok(Self { control_type_by_role: serde_json::from_str(text)? })
    }

    pub fn bundled() -> Self {
        Self::from_json(ROLE_DATA).unwrap_or(Self { control_type_by_role: BTreeMap::new() })
    }

    pub fn control_type_id(&self, role: &str) -> Option<i32> {
        self.control_type_by_role.get(&role.to_lowercase()).copied()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bundled_roles_cover_the_content_roles() {
        let roles = UiaRoleMap::from_json(ROLE_DATA).expect("data file parses");
        assert_eq!(roles.control_type_id("button"), Some(50000));
        assert_eq!(roles.control_type_id("MenuItem"), Some(50011));
        assert_eq!(roles.control_type_id("treeitem"), Some(50024));
        assert_eq!(roles.control_type_id("edit"), Some(50004));
        assert_eq!(roles.control_type_id("menu"), Some(50009));
        assert_eq!(roles.control_type_id("nonsense"), None);
    }
}
