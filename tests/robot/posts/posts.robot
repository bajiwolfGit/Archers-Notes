*** Settings ***
Resource          ../resources/app_common.resource
Suite Setup       Start Browser
Test Setup        Start Test Context
Test Tags         posts    ui

*** Variables ***
${DRAFT_TITLE}        CI draft title
${NEW_POST_TITLE}     CI published note
${OWN_POST}           Midterms Reviewer
${OTHER_POST}         Lorem Ipsum

*** Test Cases ***
Own Post Shows Edit And Delete Controls
    Search For    ${OWN_POST}
    Get Element Count    ${POST_CARD}    ==    1
    Get Element Count    ${EDIT_POST_BUTTON}    ==    1
    Get Element Count    ${DELETE_POST_BUTTON}    ==    1
    Get Element Count    ${MORE_OPTIONS_BUTTON}    ==    0

Other Users Posts Have No Edit Or Delete Controls
    [Tags]    authorization
    Search For    ${OTHER_POST}
    Get Element Count    ${POST_CARD}    ==    1
    Get Element Count    ${EDIT_POST_BUTTON}    ==    0
    Get Element Count    ${DELETE_POST_BUTTON}    ==    0
    Get Element Count    ${MORE_OPTIONS_BUTTON}    ==    1

Owner Can Edit A Post
    Search For    ${OWN_POST}
    Click    ${EDIT_POST_BUTTON}
    Get Text    ${POST_MODAL} >> h2    ==    Edit Post
    Get Property    ${POST_TITLE_INPUT}    value    ==    ${OWN_POST}
    Fill Text    ${POST_TITLE_INPUT}    ${OWN_POST} (edited)
    Click In Post Modal    Save Changes
    Get Element Count    ${POST_MODAL}    ==    0
    Get Text    ${POST_CARD}    contains    ${OWN_POST} (edited)

Edited Post Survives A Page Reload
    Search For    ${OWN_POST}
    Click    ${EDIT_POST_BUTTON}
    Fill Text    ${POST_TITLE_INPUT}    ${OWN_POST} (saved)
    Click In Post Modal    Save Changes
    Get Element Count    ${POST_MODAL}    ==    0
    Local Storage Should Contain    archers-notes-edited-posts    ${OWN_POST} (saved)
    Reload
    Get Text    ${POST_CARD}    contains    ${OWN_POST} (saved)

Editing A Post Requires A Title
    Search For    ${OWN_POST}
    Click    ${EDIT_POST_BUTTON}
    Fill Text    ${POST_TITLE_INPUT}    ${EMPTY}
    Click In Post Modal    Save Changes
    Get Text    ${POST_MODAL} >> [role="alert"]    ==    Please enter a title.

Owner Can Delete A Post
    [Tags]    guessed-selectors
    Search For    ${OWN_POST}
    Click    ${DELETE_POST_BUTTON}
    Click    ${DELETE_CONFIRM_BUTTON}
    Get Text    css=main    contains    No results found
    Local Storage Should Contain    archers-notes-deleted-posts    1

New Post Requires A Title
    [Tags]    guessed-selectors
    Open New Post Modal
    Click In Post Modal    Post Note
    Get Text    ${POST_MODAL} >> [role="alert"]    ==    Please enter a title.

New Post Requires A Course
    [Tags]    guessed-selectors
    Open New Post Modal
    Fill Text    ${POST_TITLE_INPUT}    ${NEW_POST_TITLE}
    Click In Post Modal    Post Note
    Get Text    ${POST_MODAL} >> [role="alert"]    ==    Please select a course.

Student Can Publish A New Post
    [Tags]    guessed-selectors
    Open New Post Modal
    Fill Text    ${POST_TITLE_INPUT}    ${NEW_POST_TITLE}
    Click    ${COURSE_PICKER}
    Click    ${POST_MODAL} >> text=STALGCM >> nth=0
    Click    ${POST_BODY_EDITOR}
    Type Text    ${POST_BODY_EDITOR}    Notes written by the CI suite.
    Click In Post Modal    Post Note
    Get Element Count    ${POST_MODAL}    ==    0
    Search For    ${NEW_POST_TITLE}
    Get Text    ${POST_CARD}    contains    ${NEW_POST_TITLE}

Save Draft Stores The Draft
    [Tags]    guessed-selectors
    Open New Post Modal
    Fill Text    ${POST_TITLE_INPUT}    ${DRAFT_TITLE}
    Click In Post Modal    Save Draft
    Get Element Count    ${POST_MODAL}    ==    0
    Local Storage Should Contain    archers-notes-drafts    ${DRAFT_TITLE}

Saved Draft Appears On The Drafts Page
    [Tags]    guessed-selectors
    Open New Post Modal
    Fill Text    ${POST_TITLE_INPUT}    ${DRAFT_TITLE}
    Click In Post Modal    Save Draft
    Local Storage Should Contain    archers-notes-drafts    ${DRAFT_TITLE}
    Go To App    /main/drafts
    Get Text    css=main    contains    ${DRAFT_TITLE}

Closing With Changes Offers To Save A Draft
    [Tags]    guessed-selectors
    Open New Post Modal
    Fill Text    ${POST_TITLE_INPUT}    ${DRAFT_TITLE}
    Click    ${POST_MODAL} >> button[aria-label="Close modal"]
    Get Text    ${CONFIRM_DIALOG} >> h3    ==    Save as Draft?
    Click In Confirm Dialog    Save Draft
    Get Element Count    ${POST_MODAL}    ==    0
    Local Storage Should Contain    archers-notes-drafts    ${DRAFT_TITLE}

Discarding Changes Does Not Store A Draft
    [Tags]    guessed-selectors
    Open New Post Modal
    Fill Text    ${POST_TITLE_INPUT}    ${DRAFT_TITLE}
    Click    ${POST_MODAL} >> button[aria-label="Close modal"]
    Click In Confirm Dialog    Discard
    Get Element Count    ${POST_MODAL}    ==    0
    Local Storage Should Not Contain    archers-notes-drafts    ${DRAFT_TITLE}

Closing An Untouched Modal Needs No Confirmation
    [Tags]    guessed-selectors
    Open New Post Modal
    Click    ${POST_MODAL} >> button[aria-label="Close modal"]
    Get Element Count    ${POST_MODAL}    ==    0
    Get Element Count    ${CONFIRM_DIALOG}    ==    0

Clearing A Note Asks For Confirmation And Resets The Form
    [Tags]    guessed-selectors
    Open New Post Modal
    Fill Text    ${POST_TITLE_INPUT}    ${DRAFT_TITLE}
    Click In Post Modal    Clear
    Get Text    ${CONFIRM_DIALOG} >> h3    ==    Clear Note?
    Click In Confirm Dialog    Clear
    Get Property    ${POST_TITLE_INPUT}    value    ==    ${EMPTY}

Cancelling Clear Keeps The Form
    [Tags]    guessed-selectors
    Open New Post Modal
    Fill Text    ${POST_TITLE_INPUT}    ${DRAFT_TITLE}
    Click In Post Modal    Clear
    Click In Confirm Dialog    Cancel
    Get Property    ${POST_TITLE_INPUT}    value    ==    ${DRAFT_TITLE}
