*** Settings ***
Resource          ../resources/app_common.resource
Suite Setup       Start Browser
Test Setup        Start Signed In Test Context    ${STUDENT_TWO}
Test Tags         reactions-and-comments    ui

*** Variables ***
${POST_UNDER_TEST}     Midterms Reviewer
${NEW_COMMENT}         Comment written by the CI suite

*** Test Cases ***
Liking A Post Adds One To The Count
    Search For    ${POST_UNDER_TEST}
    Get Text    ${LIKE_BUTTON}    ==    0
    Get Attribute    ${LIKE_BUTTON}    aria-pressed    ==    false
    Click    ${LIKE_BUTTON}
    Get Text    ${LIKE_BUTTON}    ==    1
    Get Attribute    ${LIKE_BUTTON}    aria-pressed    ==    true

Unliking A Post Restores The Count
    Search For    ${POST_UNDER_TEST}
    ${pressed}=    Get Attribute    ${LIKE_BUTTON}    aria-pressed
    IF    '${pressed}' != 'true'
        Click    ${LIKE_BUTTON}
    END
    Get Text    ${LIKE_BUTTON}    ==    1
    Get Attribute    ${LIKE_BUTTON}    aria-pressed    ==    true
    Click    ${LIKE_BUTTON}
    Get Text    ${LIKE_BUTTON}    ==    0
    Get Attribute    ${LIKE_BUTTON}    aria-pressed    ==    false

Comment Button Opens The Post Page
    Search For    ${POST_UNDER_TEST}
    Click    css=article button[aria-label$="comments"]
    Get Url    *=    /posts/

Student Can Add A Comment
    [Tags]    guessed-selectors
    Sign In As    ${STUDENT_ONE}
    Search For    ${POST_UNDER_TEST}
    Click    css=article button:text-is("${POST_UNDER_TEST}")
    Click    ${COMMENT_PLACEHOLDER}
    Keyboard Input    type    ${NEW_COMMENT}
    Click    ${COMMENT_SUBMIT_BUTTON}
    Get Text    css=body    contains    ${NEW_COMMENT}
