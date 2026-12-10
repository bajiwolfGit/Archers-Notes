*** Settings ***
Library           Browser    timeout=15s    retry_assertions_for=8s
Library           String
Library           ../authorization/api_client.py
Library           ../seed/seed_posts.py

*** Variables ***
${FRONTEND_URL}           %{FRONTEND_URL=http://localhost:3000}
${HEADLESS}               ${TRUE}
${VIEWPORT_WIDTH}         ${1440}
${VIEWPORT_HEIGHT}        ${900}
${STUDENT_ONE}           %{TEST_STUDENT_EMAIL=student1@dlsu.edu.ph}
${STUDENT_TWO}           %{TEST_STUDENT_TWO_EMAIL=student2@dlsu.edu.ph}
${PASSWORD}               %{TEST_PASSWORD=CiTestPassw0rd!}

${POST_MODAL}             css=[role="dialog"][aria-labelledby="post-notes-title"]
${CONFIRM_DIALOG}         css=[role="alertdialog"]
${POST_TITLE_INPUT}       css=#note-title
${POST_CARD}              css=article
${LIKE_BUTTON}            css=article button[aria-pressed]:not([aria-label])
${EDIT_POST_BUTTON}       css=article button[aria-label="Edit post"]
${DELETE_POST_BUTTON}     css=article button[aria-label="Delete post"]
${MORE_OPTIONS_BUTTON}    css=article button[aria-label="More options"]
${SORT_BUTTON}            css=button[aria-label="Sort search results"]
${ACTIVE_PANEL}           css=[role="tabpanel"]:not([hidden])
${NOTES_SEARCH_INPUT}     css=#notes-search
${ACTIVITY_SEARCH_INPUT}  css=#activity-search
${NOTES_FOUND_TEXT}       css=p:has-text("notes found")

${POST_NOTES_BUTTON}      css=button:text-matches("Post Notes?|Create Post", "i"):visible >> nth=0
${COURSE_PICKER}          ${POST_MODAL} >> text=/select.*course/i >> nth=0
${POST_BODY_EDITOR}       ${POST_MODAL} >> css=.ProseMirror >> nth=0
${DELETE_CONFIRM_BUTTON}  css=button:text-is("Delete"):visible
${COMMENT_PLACEHOLDER}    css=p[data-placeholder="Join the conversation"]
${COMMENT_SUBMIT_BUTTON}  css=button:text-is("Comment"):visible

*** Keywords ***
Start Browser
    New Browser    chromium    headless=${HEADLESS}

Start Test Context
    &{viewport}=    Create Dictionary    width=${VIEWPORT_WIDTH}    height=${VIEWPORT_HEIGHT}
    New Context    viewport=${viewport}

# Pages behind the login (feed, search, posts) redirect guests to the landing page
Start Signed In Test Context
    [Arguments]    ${email}=${STUDENT_ONE}
    Start Test Context
    Sign In As    ${email}

Open App
    [Arguments]    ${path}=/
    New Page    ${FRONTEND_URL}${path}
    Sleep    1s

Go To App
    [Arguments]    ${path}
    Go To    ${FRONTEND_URL}${path}
    Sleep    1s

Search For
    [Arguments]    ${query}
    ${encoded}=    Evaluate    urllib.parse.quote($query)    modules=urllib.parse
    Open App    /search?q=${encoded}

Read Local Storage
    [Arguments]    ${key}
    TRY
        ${value}=    LocalStorage Get Item    ${key}
    EXCEPT
        ${value}=    Set Variable    ${EMPTY}
    END
    ${value}=    Convert To String    ${value}
    RETURN    ${value}

Check Local Storage Contains
    [Arguments]    ${key}    ${text}
    ${value}=    Read Local Storage    ${key}
    Should Contain    ${value}    ${text}

Local Storage Should Contain
    [Arguments]    ${key}    ${text}
    Wait Until Keyword Succeeds    5s    200ms    Check Local Storage Contains    ${key}    ${text}

Local Storage Should Not Contain
    [Arguments]    ${key}    ${text}
    ${value}=    Read Local Storage    ${key}
    Should Not Contain    ${value}    ${text}

Open New Post Modal
    Open App    /search
    Click    ${POST_NOTES_BUTTON}
    Get Text    ${POST_MODAL} >> h2    ==    Post Notes

Click In Post Modal
    [Arguments]    ${text}
    Click    ${POST_MODAL} >> button:text-is("${text}")

Click In Confirm Dialog
    [Arguments]    ${text}
    Click    ${CONFIRM_DIALOG} >> button:text-is("${text}")

Open Admin Notes
    Open App    /admin/notes
    Get Element Count    css=h1:text-is("Notes")    ==    1

Sign In As
    [Arguments]    ${email}
    ${header}=    Sign In    ${email}    ${PASSWORD}
    @{pairs}=    Split String    ${header}    ;${SPACE}
    FOR    ${pair}    IN    @{pairs}
        ${name}    ${value}=    Split String    ${pair}    =    max_split=1
        Add Cookie    ${name}    ${value}    domain=localhost    path=/
    END

Own Posts Should Contain
    [Arguments]    ${email}    ${text}
    Wait Until Keyword Succeeds    8s    500ms    Check Own Posts    ${email}    ${text}    ${True}

Own Posts Should Not Contain
    [Arguments]    ${email}    ${text}
    Check Own Posts    ${email}    ${text}    ${False}

Check Own Posts
    [Arguments]    ${email}    ${text}    ${expected}
    ${cookie}=    Sign In    ${email}    ${PASSWORD}
    ${status}    ${body}=    Api Request    GET    /posts/mine    cookie=${cookie}
    Should Be Equal As Integers    ${status}    200
    IF    ${expected}
        Should Contain    ${body}    ${text}
    ELSE
        Should Not Contain    ${body}    ${text}
    END
