*** Settings ***
Resource          ../resources/app_common.resource
Suite Setup       Start Browser
Test Setup        Start Test Context
Test Tags         search    ui

*** Test Cases ***
Search Page Prompts For A Keyword
    Open App    /search
    Get Text    css=main    contains    Enter a keyword to search.

Keyword Finds Matching Notes
    Search For    Midterms
    Get Element Count    ${POST_CARD}    ==    1
    Get Text    ${POST_CARD}    contains    Midterms Reviewer

Search Ignores Letter Case
    Search For    MIDTERMS REVIEWER
    Get Element Count    ${POST_CARD}    ==    1
    Get Text    ${POST_CARD}    contains    Midterms Reviewer

Search Matches Note Content
    Search For    transaction isolation
    Get Element Count    ${POST_CARD}    ==    1
    Get Text    ${POST_CARD}    contains    Advanced Database Midterm Reviewer

Search Matches Author Name
    Search For    Alan Smith
    Get Text    ${POST_CARD}    contains    Software Engineering Project Guidelines

Search Matches Course Code
    Search For    CSARCH2
    Get Element Count    ${POST_CARD}    ==    2

Unknown Keyword Shows No Results
    Search For    zzzznotarealkeyword
    Get Text    css=main    contains    No results found
    Get Element Count    ${POST_CARD}    ==    0

Courses Tab Lists Matching Course Codes
    Search For    CSARCH2
    Open Search Tab    Courses
    Get Element Count    css=main a:has-text("View notes for this course")    ==    1
    Get Element Count    ${POST_CARD}    ==    0

Notes Tab Hides Course Results
    Search For    CSARCH2
    Open Search Tab    Notes
    Get Element Count    ${POST_CARD}    ==    2
    Get Element Count    css=main a:has-text("View notes for this course")    ==    0

People Tab Lists Matching Authors
    Search For    Carmy
    Open Search Tab    People
    Get Element Count    css=main a:has-text("View Profile")    ==    1
    Get Element Count    ${POST_CARD}    ==    0

Sort Defaults To Most Relevant
    Search For    reviewer
    Get Text    ${SORT_BUTTON}    ==    Most Relevant

Sorting By Trending Puts The Most Liked Note First
    Search For    reviewer
    Get Element Count    ${POST_CARD}    ==    4
    Choose Sort Option    Trending
    Get Text    ${POST_CARD} >> nth=0    contains    Midterms Reviewer

Sorting By Latest Puts The Newest Note First
    Search For    reviewer
    Choose Sort Option    Latest
    Get Text    ${POST_CARD} >> nth=0    contains    Advanced Database Midterm Reviewer

Course Result Links To The Course Feed
    [Tags]    guessed-selectors
    Search For    CSARCH2
    Open Search Tab    Courses
    Click    css=main a:has-text("View notes for this course")
    Get Url    *=    course=CSARCH2

*** Keywords ***
Open Search Tab
    [Arguments]    ${name}
    Click    css=main button:text-is("${name}")

Choose Sort Option
    [Arguments]    ${option}
    Click    ${SORT_BUTTON}
    Click    css=main button:text-is("${option}")
