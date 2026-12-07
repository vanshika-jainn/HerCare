"""Read lab values from a photo or PDF of a lab report (the file isn't stored)."""
import anthropic
from flask import Blueprint, current_app, jsonify, request

from auth import require_user
from files import file_block
from minidoc import client, friendly_error

bp = Blueprint("reports", __name__)

LAB_TOOL = {
    "name": "record_lab_values",
    "description": "Record values read from the lab report, converted to the units given.",
    "input_schema": {
        "type": "object",
        "properties": {
            "readable": {"type": "boolean", "description": "False if this isn't a lab report or can't be read."},
            "report_date": {"type": ["string", "null"], "description": "Sample or report date as YYYY-MM-DD, if printed."},
            "hb": {"type": ["number", "null"], "description": "Haemoglobin in g/dL."},
            "vitd": {"type": ["number", "null"], "description": "25-OH vitamin D in ng/mL (nmol/L ÷ 2.5)."},
            "b12": {"type": ["number", "null"], "description": "Vitamin B12 in pg/mL (pmol/L × 1.355)."},
            "tsh": {"type": ["number", "null"], "description": "TSH in mIU/L (µIU/mL is the same)."},
            "fbs": {"type": ["number", "null"], "description": "Fasting plasma glucose in mg/dL (mmol/L × 18)."},
            "hba1c": {"type": ["number", "null"], "description": "HbA1c in %."},
            "other": {
                "type": "array",
                "description": "Other test results on the report, as printed.",
                "items": {
                    "type": "object",
                    "properties": {
                        "name": {"type": "string"},
                        "value": {"type": "string"},
                        "unit": {"type": "string"},
                        "reference_range": {"type": "string"},
                    },
                    "required": ["name", "value"],
                },
            },
        },
        "required": ["readable"],
    },
}


@bp.post("/api/reports/extract")
@require_user
def extract():
    if not current_app.config["ANTHROPIC_API_KEY"]:
        return jsonify(error="Report reading needs ANTHROPIC_API_KEY on the server."), 503
    doc, error = file_block(request.files.get("file"))
    if error:
        return jsonify(error=error), 400

    try:
        resp = client().messages.create(
            model=current_app.config["MINIDOC_MODEL"],
            max_tokens=1500,
            tools=[LAB_TOOL],
            tool_choice={"type": "tool", "name": "record_lab_values"},
            messages=[{"role": "user", "content": [
                doc,
                {"type": "text", "text": "Read this medical lab report and record the values exactly as printed, "
                                         "converting units where the tool says so. Use null for tests that aren't on it. "
                                         "Don't guess unreadable numbers."},
            ]}],
        )
    except anthropic.APIError as exc:
        return jsonify(error=friendly_error(exc)), 502

    for block in resp.content:
        if block.type == "tool_use":
            return jsonify(values=block.input)
    return jsonify(error="Couldn't read that report. Try a clearer photo."), 422
