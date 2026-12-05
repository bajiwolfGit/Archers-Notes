*** Settings ***
Resource          ../resources/app_common.resource
Suite Setup       Start Browser
Test Setup        Start Test Context
Test Tags         posts    ui

*** Variables ***
${NEW_POST_TITLE}     CI published note
${DRAFT_LABEL}        CI draft

*** Test Cases ***
Own Post Shows Edit And Delete Controls
    ${title}=    Create Unique Post    ${STUDENT_ONE}    CI own post
    Sign In As    ${STUDENT_ONE}
    Search For    ${title}
    Get Element Count    ${POST_CARD}    ==    1
    Get Element Count    ${EDIT_POST_BUTTON}    ==    1
    Get Element Count    ${DELETE_POST_BUTTON}    ==    1
    Get Element Count    ${MORE_OPTIONS_BUTTON}    ==    0

Other Users Posts Have No Edit Or Delete Controls
    [Tags]    authorization
    ${title}=    Create Unique Post    ${STUDENT_TWO}    CI other post
    Sign In As    ${STUDENT_ONE}
    Search For    ${title}
    Get Element Count    ${POST_CARD}    ==    1
    Get Element Count    ${EDIT_POST_BUTTON}    ==    0
    Get Element Count    ${DELETE_POST_BUTTON}    ==    0
    Get Element Count    ${MORE_OPTIONS_BUTTON}    ==    1

Owner Can Edit A Post
    ${title}=    Create Unique Post    ${STUDENT_ONE}    CI edit post
    Sign In As    ${STUDENT_ONE}
    Search For    ${title}
    Click    ${EDIT_POST_BUTTON}
    Get Text    ${POST_MODAL} >> h2    ==    Edit Post
    Get Property    ${POST_TITLE_INPUT}    value    ==    ${title}
    Fill Text    ${POST_TITLE_INPUT}    ${title} (edited)
    Click In Post Modal    Save Changes
    Get Element Count    ${POST_MODAL}    ==    0
    Get Text    ${POST_CARD}    contains    ${title} (edited)

Edited Post Survives A Page Reload
    ${title}=    Create Unique Post    ${STUDENT_ONE}    CI reload post
    Sign In As    ${STUDENT_ONE}
    Search For    ${title}
    Click    ${EDIT_POST_BUTTON}
    Fill Text    ${POST_TITLE_INPUT}    ${title} (saved)
    Click In Post Modal    Save Changes
    Get Element Count    ${POST_MODAL}    ==    0
    Reload
    Get Text    ${POST_CARD}    contains    ${title} (saved)

Editing A Post Requires A Title
    ${title}=    Create Unique Post    ${STUDENT_ONE}    CI title check
    Sign In As    ${STUDENT_ONE}
    Search For    ${title}
    Click    ${EDIT_POST_BUTTON}
    Fill Text    ${POST_TITLE_INPUT}    ${EMPTY}
    Click In Post Modal    Save Changes
    Get Text    ${POST_MODAL} >> [role="alert"]    ==    Please enter a title.

Owner Can Delete A Post
    [Tags]    guessed-selectors
    ${title}=    Create Unique Post    ${STUDENT_ONE}    CI delete post
    Sign In As    ${STUDENT_ONE}
    Search For    ${title}
    Click    ${DELETE_POST_BUTTON}
    Click    ${DELETE_CONFIRM_BUTTON}
    Get Text    css=main    contains    No results found

New Post Requires A Title
    [Tags]    guessed-selectors
    Sign In As    ${STUDENT_ONE}
    Open New Post Modal
    Click In Post Modal    Post Note
    Get Text    ${POST_MODAL} >> [role="alert"]    ==    Please enter a title.

New Post Requires A Course
    [Tags]    guessed-selectors
    Sign In As    ${STUDENT_ONE}
    Open New Post Modal
    Fill Text    ${POST_TITLE_INPUT}    ${NEW_POST_TITLE}
    Click In Post Modal    Post Note
    Get Text    ${POST_MODAL} >> [role="alert"]    ==    Please select a course.

Student Can Publish A New Post
    [Tags]    guessed-selectors
    ${title}=    Evaluate    "${NEW_POST_TITLE} " + str(__import__("time").time_ns())
    Sign In As    ${STUDENT_ONE}
    Open New Post Modal
    Fill Text    ${POST_TITLE_INPUT}    ${title}
    Click    ${COURSE_PICKER}
    Click    ${POST_MODAL} >> text=STALGCM >> nth=0
    Click    ${POST_BODY_EDITOR}
    Type Text    ${POST_BODY_EDITOR}    Notes written by the CI suite.
    Click In Post Modal    Post Note
    Get Element Count    ${POST_MODAL}    ==    0
    Search For    ${title}
    Get Text    ${POST_CARD}    contains    ${title}

Save Draft Stores The Draft
    [Tags]    guessed-selectors
    ${title}=    Unique Draft Title
    Sign In As    ${STUDENT_ONE}
    Open New Post Modal
    Fill Text    ${POST_TITLE_INPUT}    ${title}
    Click    ${COURSE_PICKER}
    Click    ${POST_MODAL} >> text=STALGCM >> nth=0
    Click In Post Modal    Save Draft
    Get Element Count    ${POST_MODAL}    ==    0
    Own Posts Should Contain    ${STUDENT_ONE}    ${title}

Saved Draft Appears On The Drafts Page
    [Tags]    guessed-selectors
    ${title}=    Unique Draft Title
    Sign In As    ${STUDENT_ONE}
    Open New Post Modal
    Fill Text    ${POST_TITLE_INPUT}    ${title}
    Click    ${COURSE_PICKER}
    Click    ${POST_MODAL} >> text=STALGCM >> nth=0
    Click In Post Modal    Save Draft
    Own Posts Should Contain    ${STUDENT_ONE}    ${title}
    Go To App    /main/drafts
    Get Text    css=main    contains    ${title}

Closing With Changes Offers To Save A Draft
    [Tags]    guessed-selectors
    ${title}=    Unique Draft Title
    Sign In As    ${STUDENT_ONE}
    Open New Post Modal
    Fill Text    ${POST_TITLE_INPUT}    ${title}
    Click    ${COURSE_PICKER}
    Click    ${POST_MODAL} >> text=STALGCM >> nth=0
    Click    ${POST_MODAL} >> button[aria-label="Close modal"]
    Get Text    ${CONFIRM_DIALOG} >> h3    ==    Save as Draft?
    Click In Confirm Dialog    Save Draft
    Get Element Count    ${POST_MODAL}    ==    0
    Own Posts Should Contain    ${STUDENT_ONE}    ${title}

Discarding Changes Does Not Store A Draft
    [Tags]    guessed-selectors
    ${title}=    Unique Draft Title
    Sign In As    ${STUDENT_ONE}
    Open New Post Modal
    Fill Text    ${POST_TITLE_INPUT}    ${title}
    Click    ${POST_MODAL} >> button[aria-label="Close modal"]
    Click In Confirm Dialog    Discard
    Get Element Count    ${POST_MODAL}    ==    0
    Own Posts Should Not Contain    ${STUDENT_ONE}    ${title}

Closing An Untouched Modal Needs No Confirmation
    [Tags]    guessed-selectors
    Sign In As    ${STUDENT_ONE}
    Open New Post Modal
    Click    ${POST_MODAL} >> button[aria-label="Close modal"]
    Get Element Count    ${POST_MODAL}    ==    0
    Get Element Count    ${CONFIRM_DIALOG}    ==    0

Clearing A Note Asks For Confirmation And Resets The Form
    [Tags]    guessed-selectors
    Sign In As    ${STUDENT_ONE}
    Open New Post Modal
    Fill Text    ${POST_TITLE_INPUT}    ${DRAFT_LABEL}
    Click In Post Modal    Clear
    Get Text    ${CONFIRM_DIALOG} >> h3    ==    Clear Note?
    Click In Confirm Dialog    Clear
    Get Property    ${POST_TITLE_INPUT}    value    ==    ${EMPTY}

Cancelling Clear Keeps The Form
    [Tags]    guessed-selectors
    Sign In As    ${STUDENT_ONE}
    Open New Post Modal
    Fill Text    ${POST_TITLE_INPUT}    ${DRAFT_LABEL}
    Click In Post Modal    Clear
    Click In Confirm Dialog    Cancel
    Get Property    ${POST_TITLE_INPUT}    value    ==    ${DRAFT_LABEL}

*** Keywords ***
Unique Draft Title
    ${suffix}=    Evaluate    __import__("time").time_ns()
    RETURN    ${DRAFT_LABEL} ${suffix}
