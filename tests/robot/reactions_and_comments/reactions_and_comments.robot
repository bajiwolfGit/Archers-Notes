*** Settings ***
Resource          ../resources/app_common.resource
Suite Setup       Start Browser
Test Setup        Start Test Context
Test Tags         reactions-and-comments    ui

*** Variables ***
${POST_UNDER_TEST}     Midterms Reviewer
${NEW_COMMENT}         Comment written by the CI suite

*** Test Cases ***
Liking A Post Adds One To The Count
    Search For    ${POST_UNDER_TEST}
    Get Text    ${LIKE_BUTTON}    ==    67
    Get Attribute    ${LIKE_BUTTON}    aria-pressed    ==    false
    Click    ${LIKE_BUTTON}
    Get Text    ${LIKE_BUTTON}    ==    68
    Get Attribute    ${LIKE_BUTTON}    aria-pressed    ==    true

Unliking A Post Restores The Count
    Search For    ${POST_UNDER_TEST}
    Click    ${LIKE_BUTTON}
    Get Text    ${LIKE_BUTTON}    ==    68
    Click    ${LIKE_BUTTON}
    Get Text    ${LIKE_BUTTON}    ==    67
    Get Attribute    ${LIKE_BUTTON}    aria-pressed    ==    false

Comment Button Opens The Post Page
    Search For    ${POST_UNDER_TEST}
    Click    css=article button[aria-label$="comments"]
    Get Url    *=    /posts/1

Post Page Shows The Existing Comment
    [Tags]    guessed-selectors
    Open App    /posts/1
    Get Text    css=body    contains    Wow! Thank for this

Student Can Add A Comment
    [Tags]    guessed-selectors
    Open App    /posts/1
    Click    ${COMMENT_PLACEHOLDER}
    Keyboard Input    type    ${NEW_COMMENT}
    Click    ${COMMENT_SUBMIT_BUTTON}
    Get Text    css=body    contains    ${NEW_COMMENT}
