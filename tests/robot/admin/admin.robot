*** Settings ***
Resource          ../resources/app_common.resource
Suite Setup       Start Browser
Test Setup        Start Test Context
Test Tags         admin    ui

*** Variables ***
${NOTE_ROW}     css=tr:has-text("Midterms Reviewer")

*** Test Cases ***
Notes Directory Lists Every Note
    Open Admin Notes
    Get Text    ${NOTES_FOUND_TEXT}    ==    7 notes found
    Get Element Count    css=tbody tr    ==    7

Search Notes By Title
    Open Admin Notes
    Fill Text    ${NOTES_SEARCH_INPUT}    Graph
    Get Text    ${NOTES_FOUND_TEXT}    ==    1 notes found
    Get Text    css=tbody    contains    Graph Algorithms Cheat Sheet

Search Notes By Author
    Open Admin Notes
    Fill Text    ${NOTES_SEARCH_INPUT}    Carmy
    Get Text    ${NOTES_FOUND_TEXT}    ==    2 notes found

Search With No Match Shows A Message
    Open Admin Notes
    Fill Text    ${NOTES_SEARCH_INPUT}    zzzznomatch
    Get Text    css=body    contains    No notes match your search or filters.

Filter Notes By Reported Status
    Open Admin Notes
    Pick Filter Option    Status    Reported
    Get Text    ${NOTES_FOUND_TEXT}    ==    2 notes found

Filter Notes By In Review Status
    Open Admin Notes
    Pick Filter Option    Status    In Review
    Get Text    ${NOTES_FOUND_TEXT}    ==    1 notes found
    Get Text    css=tbody    contains    Computer Architecture Reviewer

Filter Notes By Course
    Open Admin Notes
    Pick Filter Option    Course    CSARCH2
    Get Text    ${NOTES_FOUND_TEXT}    ==    2 notes found

Admin Can Hide And Restore A Note
    Open Admin Notes
    Get Text    ${NOTE_ROW} >> css=span    ==    Live
    Click    ${NOTE_ROW} >> button:text-is("Hide")
    Get Text    ${NOTE_ROW} >> css=span    ==    Hidden
    Click    ${NOTE_ROW} >> button:text-is("Restore")
    Get Text    ${NOTE_ROW} >> css=span    ==    Live

Hidden Notes Can Be Filtered
    Open Admin Notes
    Click    ${NOTE_ROW} >> button:text-is("Hide")
    Pick Filter Option    Status    Hidden
    Get Text    ${NOTES_FOUND_TEXT}    ==    1 notes found

Admin Can Open A Note For Moderation
    Open Admin Notes
    Click    ${NOTE_ROW} >> a:text-is("Open")
    Get Url    *=    /admin/notes/1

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
Pick Filter Option
    [Arguments]    ${label}    ${option}
    Click    css=button[aria-label="${label}"]
    Click    css=button[role="option"]:has(span:text-is("${option}"))
