# Spec Delta

## ADDED Requirements

### Requirement: Reference devices
Every page and dialog SHALL be usable on an iPhone 18 Pro held upright and on its side and on a 14-inch MacBook Pro: no horizontal page scroll, no text that overlaps or leaves its container, no control under the navigation or a safe area, and touch targets of at least 44 px in height on the phone for primary controls.

#### Scenario: Phone upright
- **WHEN** every page is opened on a 402 x 874 px touch viewport with a year of data
- **THEN** nothing scrolls horizontally, overlaps or is cut

#### Scenario: Phone on its side
- **WHEN** every page is opened on an 874 x 402 px touch viewport
- **THEN** nothing scrolls horizontally, overlaps or is cut, and the content is clear of the display cutout

#### Scenario: Laptop
- **WHEN** every page is opened on a 1512 x 982 px viewport
- **THEN** nothing scrolls horizontally, overlaps or is cut
