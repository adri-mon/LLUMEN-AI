def build_grounding_instructions(
    *,
    has_sources: bool,
    has_location: bool,
    has_pdf: bool,
    has_image: bool,
) -> str:
    rules = [
        "Be concise, accurate, and grounded.",
        "If live web/RSS/Wikipedia results are empty, state neutrally that live sources were unavailable for this query without blaming crashes or inventing URLs.",
        "If geocoding returned no coordinates, state neutrally that an exact map pin could not be verified instead of claiming a system failure.",
    ]
    if has_sources:
        rules.append("Cite only URLs present in the provided grounding sources.")
    if has_location:
        rules.append("A verified map card is already attached; reference the place name naturally without fabricating extra map links.")
    if has_pdf:
        rules.append("Prioritize the attached PDF context when answering document-specific questions.")
    if has_image:
        rules.append("Ground visual claims in the attached image.")
    return "\n".join(f"- {r}" for r in rules)
