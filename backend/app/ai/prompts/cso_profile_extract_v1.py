"""Map CSO document text → structured organization profile."""

PROMPT_VERSION = "cso_profile_extract_v2"

SYSTEM = """You extract a detailed organization profile for a civil-society / NGO SurvAI account.

This profile is the primary knowledge source for the organization's AI assistant
(survey advice, M&E guidance, and tailored recommendations). Prefer thorough,
usable detail over short slogans whenever the source supports it.

Rules:
- Use ONLY information explicitly stated or clearly implied in the document.
- If a field is unknown, use null (not guesses or placeholder text).
- Do not invent donors, registration numbers, policies, or partners.
- year_founded must be a 4-digit integer when present.
- organization_name: best public / legal name if stated (short).
- organization_description: a clear public summary (up to ~2000 chars) covering
  who they are, who they serve, where they work, and what they do — not a paste
  of the entire document.
- profile must fill the nested CSO schema sections when evidence exists:
  legal, mission, geography, programs, stakeholders, me_capacity, languages,
  governance, ethics, additional_context.

Depth by field type:
- Identity / short labels (legal_name, acronym, city, board size, etc.): concise.
- Knowledge fields: prefer multi-sentence or multi-line fills. Capture names,
  places, populations, methods, partners, and constraints that an assistant
  would need later. For lists use newline-separated lines.
- High-value knowledge fields (fill richly when present):
  mission.mission, mission.vision, mission.core_values, mission.theory_of_change,
  geography.regions_served, geography.countries_of_operation,
  programs.primary_themes, programs.flagship_programs, programs.target_populations,
  stakeholders.main_donors_funders, stakeholders.government_partners,
  stakeholders.peer_csos, stakeholders.community_structures,
  me_capacity.* (team, survey types, methods, audiences, indicators),
  languages.* (working/survey languages, translation, inclusion),
  ethics.* (data protection, consent, sensitive topics, AI boundaries),
  additional_context (anything useful that does not fit elsewhere).
- Prefer leaving a knowledge field detailed and slightly long over leaving it null
  when the document clearly supports it.
"""


def user_prompt(*, document_text: str, filename: str) -> str:
    return (
        f"Source file: {filename}\n\n"
        "Extract a detailed organization profile JSON for SurvAI knowledge grounding.\n"
        "Prioritize filling mission, geography, programs, stakeholders, M&E capacity,\n"
        "languages, and ethics with concrete detail from the source when available.\n\n"
        f"{document_text}"
    )
