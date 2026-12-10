*** Settings ***
Resource          ../resources/app_common.resource
Suite Setup       Start Browser
Test Setup        Start Signed In Test Context    ${STUDENT_ONE}
Test Tags         reporting    ui

*** Variables ***
${OTHER_POST}          Software Engineering Project Guidelines
${OWN_POST}            Midterms Reviewer
${REPORT_HEADING}      css=h2:text-is("Submit a Report")
${SUCCESS_HEADING}     css=h2:text-is("Report Submitted Successfully!")

*** Test Cases ***
Own Post Has No Report Option
    Sign In As    ${STUDENT_ONE}
    Search For    ${OWN_POST}
    Get Element Count    ${MORE_OPTIONS_BUTTON}    ==    0

Student Can Open The Report Form On Another Users Post
    Search For    ${OTHER_POST}
    Open Report Form
    Get Element Count    ${REPORT_HEADING}    ==    1

Report Requires At Least One Reason
    Search For    ${OTHER_POST}
    Open Report Form
    Click    css=button:text-is("Submit")
    Get Element Count    css=[role="alert"]:has-text("Please select at least one reason.")    ==    1

Selecting A Reason Clears The Error
    Search For    ${OTHER_POST}
    Open Report Form
    Click    css=button:text-is("Submit")
    Click    css=button:text-is("Spam")
    Get Element Count    css=[role="alert"]:has-text("Please select at least one reason.")    ==    0

Student Can Submit A Report
    Search For    ${OTHER_POST}
    Open Report Form
    Click    css=button:text-is("Spam")
    Click    css=button:text-is("Harassment")
    Fill Text    css=#report-details    Reported by the CI suite
    Click    css=button:text-is("Submit")
    Get Element Count    ${SUCCESS_HEADING}    ==    1
    Click    css=button:text-is("Done")
    Get Element Count    ${SUCCESS_HEADING}    ==    0
    Get Element Count    ${REPORT_HEADING}    ==    0

Closing The Report Form Dismisses It
    Search For    ${OTHER_POST}
    Open Report Form
    Click    css=button[aria-label="Close report modal"]
    Get Element Count    ${REPORT_HEADING}    ==    0

Clear Details Button Empties The Text Box
    Search For    ${OTHER_POST}
    Open Report Form
    Fill Text    css=#report-details    some details
    Click    css=button[aria-label="Clear details"]
    Get Property    css=#report-details    value    ==    ${EMPTY}

*** Keywords ***
Open Report Form
    Click    ${MORE_OPTIONS_BUTTON}
    Click    css=button:text-is("Report")
    Get Element Count    ${REPORT_HEADING}    ==    1
