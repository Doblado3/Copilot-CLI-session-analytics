# Copilot CLI session analytics

Terms for describing reported usage and its completeness.

## Language

**Input tokens**:
Model-input traffic, including reported cache reads and writes. This is cumulative traffic, not **context occupancy**.

**Output tokens**:
Generated model-output traffic, including reported reasoning tokens.

**Context occupancy**:
The sampled amount of a model's available context window in use at an observation time.
_Avoid_: Token consumption

**AI credit**:
A unit of reported AI consumption, separate from a **premium-request unit**.

**Premium-request unit**:
A unit of reported legacy premium-request usage, separate from an **AI credit** and from money.

**Complete usage**:
A reported or derived amount with verified coverage for its stated metric, scope and period.

**Partial usage**:
A known subtotal whose coverage for the stated metric, scope or period is incomplete or unproven.

**Unknown usage**:
An amount for which no usable value is known; it is not zero.
