from triage_agent import run_strands_triage


def test_hinglish_pilibanga_sos_triage():
    res = run_strands_triage(
        "Pilibanga railway station ke bahar 8 log thand me hain, 6 kambal chahiye, dense fog"
    )
    assert res["agentSdk"] == "aws-strands-agents"
    assert res["cityKey"] == "pilibanga"
    assert res["peopleCount"] == 8
    assert res["blanketsNeeded"] == 8  # max(6 requested, 8 people)
    assert res["fogHazardLevel"] == "CRITICAL_DENSE_FOG"
    assert res["severityScore"] >= 75
    assert res["recommendedShelter"]["shelterId"] == "sh-pilibanga-01"
    assert len(res["toolTrace"]) == 3


def test_english_bhubaneswar_medical_triage():
    res = run_strands_triage(
        "Bhubaneswar ISBT 12 stranded passengers need 10 blankets and medical aid"
    )
    assert res["cityKey"] == "bhubaneswar"
    assert res["peopleCount"] == 12
    assert res["medicalNeeded"] is True
    assert res["medicalKits"] == 3
    assert len(res["toolTrace"]) == 3
