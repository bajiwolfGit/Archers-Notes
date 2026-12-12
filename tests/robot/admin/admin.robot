*** Settings ***
Resource          ../resources/app_common.resource
Library           admin_helpers.py
Suite Setup       Start Browser
Test Setup        Start Admin Test
Test Tags         admin    ui

*** Variables ***
${ADMIN}               %{TEST_ADMIN_EMAIL=admin@dlsu.edu.ph}
# Seeded by tests/robot/seed/seed_posts.py (3 posts each by CI student1 and CI student2)
${NOTE_TITLE}          Midterms Reviewer
${NOTE_ROW}            css=tr:has-text("${NOTE_TITLE}")
${FLAGGED_TITLE}       Assembly Lab Notes
${COURSE_CODE}         CS1130
${COURSE_ROW}          css=tr:has-text("${COURSE_CODE}")

*** Test Cases ***
Admin Pages Require An Admin
    [Tags]    authorization
    Start Test Context
    Sign In As    ${STUDENT_ONE}
    Open App    /admin
    Get Url    *=    /main

Notes Directory Lists The Seeded Notes
    Open Admin Notes
    Get Element Count    css=tbody tr    >=    6
    Get Text    css=tbody    contains    ${NOTE_TITLE}
    Get Text    css=tbody    contains    ${FLAGGED_TITLE}

Search Notes By Title
    Open Admin Notes
    Fill Text    ${NOTES_SEARCH_INPUT}    Assembly
    Get Text    ${NOTES_FOUND_TEXT}    ==    1 notes found
    Get Text    css=tbody    contains    ${FLAGGED_TITLE}

Search Notes By Author
    Open Admin Notes
    Fill Text    ${NOTES_SEARCH_INPUT}    CI student2
    Get Text    ${NOTES_FOUND_TEXT}    ==    3 notes found

Search With No Match Shows A Message
    Open Admin Notes
    Fill Text    ${NOTES_SEARCH_INPUT}    zzzznomatch
    Get Text    css=body    contains    No notes match your search or filters.

Filter Notes By Course
    Open Admin Notes
    Pick Filter Option    Course    CSARCH2
    Get Text    ${NOTES_FOUND_TEXT}    ==    2 notes found

Reported Note Shows As Flagged
    Report Post As    ${STUDENT_ONE}    ${FLAGGED_TITLE}
    Open Admin Notes
    Pick Filter Option    Status    Flagged
    Get Text    css=tbody    contains    ${FLAGGED_TITLE}
    Get Text    css=tbody    not contains    ${NOTE_TITLE}

Flagged Note Page Shows Its Report
    Report Post As    ${STUDENT_ONE}    ${FLAGGED_TITLE}
    Open Admin Notes
    Click    css=tr:has-text("${FLAGGED_TITLE}") >> a:text-is("Open")
    Get Url    *=    /admin/notes/
    Get Text    css=body    contains    Moderation
    Get Text    css=body    contains    Spam

Admin Can Hide And Restore A Note
    [Teardown]    Set Note Status As    ${ADMIN}    ${NOTE_TITLE}    Live
    Open Admin Notes
    Get Text    ${NOTE_ROW} >> css=span    ==    Live
    Click    ${NOTE_ROW} >> button:text-is("Hide")
    Get Text    ${NOTE_ROW} >> css=span    ==    Hidden
    Click    ${NOTE_ROW} >> button:text-is("Restore")
    Get Text    ${NOTE_ROW} >> css=span    ==    Live

Hidden Notes Can Be Filtered
    [Teardown]    Set Note Status As    ${ADMIN}    ${NOTE_TITLE}    Live
    Open Admin Notes
    Click    ${NOTE_ROW} >> button:text-is("Hide")
    Get Text    ${NOTE_ROW} >> css=span    ==    Hidden
    Pick Filter Option    Status    Hidden
    Get Text    ${NOTES_FOUND_TEXT}    ==    1 notes found

Admin Can Open A Note For Moderation
    Open Admin Notes
    Click    ${NOTE_ROW} >> a:text-is("Open")
    Get Url    *=    /admin/notes/
    Get Text    css=body    contains    Moderation
    Get Element Count    css=button:text-is("Edit Note"):visible    ==    1

Course Can Be Sent Back To Pending And Verified Again
    [Teardown]    Set Course Status As    ${ADMIN}    ${COURSE_CODE}    Verified
    Open App    /admin/courses
    Click    ${COURSE_ROW} >> button:text-is("Unverify")
    Click    css=button[role="tab"]:has-text("Pending verification")
    Get Text    css=tbody    contains    ${COURSE_CODE}
    Click    ${COURSE_ROW} >> button:text-is("Verify")
    Get Text    css=tbody    not contains    ${COURSE_CODE}

Admin Can Merge Courses Into A New Course
    # Two throwaway courses, so the seeded courses and notes stay untouched
    ${stamp}=    Get Time    epoch
    ${first}=    Set Variable    MRG${stamp}A
    ${second}=    Set Variable    MRG${stamp}B
    ${merged}=    Set Variable    MRG${stamp}N
    Create Course As    ${ADMIN}    ${first}    Merge Test One
    Create Course As    ${ADMIN}    ${second}    Merge Test Two
    Open App    /admin/courses
    Fill Text    css=#course-search    MRG${stamp}
    Check Checkbox    css=input[aria-label="Select ${first} for merge"]
    Check Checkbox    css=input[aria-label="Select ${second} for merge"]
    Click    css=button:text-is("Merge")
    Get Element Count    css=ul[aria-label="Courses to merge"] >> li    ==    2
    Fill Text    css=input[placeholder="A code no course uses yet"]    ${merged}
    Click    css=button:text-is("Create & Merge")
    # New course is verified; the merged ones stay, unverified
    Get Text    css=tr:has-text("${merged}")    contains    Verified
    Get Text    css=tr:has-text("${first}")    contains    Pending
    Get Text    css=tr:has-text("${second}")    contains    Pending

History Shows Who Posted What
    Open App    /admin/history
    Get Element Count    css=h1:text-is("History")    ==    1
    Get Text    css=tbody    contains    ${NOTE_TITLE}
    Get Text    css=tbody    contains    CI student1

Activity Log Page Loads
    Open App    /admin/activity-log
    Get Element Count    css=h1:text-is("Activity Log")    ==    1
    Get Text    css=body    contains    Entries cannot be edited or deleted.
    Get Element Count    css=th:text-is("Action")    ==    1

Activity Log Search With No Match Shows A Message
    Open App    /admin/activity-log
    Fill Text    ${ACTIVITY_SEARCH_INPUT}    zzzznomatch
    Get Text    css=body    contains    No activity matches your search or filters.

*** Keywords ***
Start Admin Test
    Start Test Context
    Sign In As    ${ADMIN}

Pick Filter Option
    [Arguments]    ${label}    ${option}
    Click    css=button[aria-label="${label}"]
    Click    css=button[role="option"]:has(span:text-is("${option}"))
