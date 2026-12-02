*** Settings ***
Library           ../authorization/api_client.py
Resource          ../resources/app_common.resource
Suite Setup       Start Browser
Test Setup        Start Test Context
Test Tags         integration

*** Variables ***
${STUDENT_EMAIL}     %{TEST_STUDENT_EMAIL=student1@dlsu.edu.ph}
${PASSWORD}          %{TEST_PASSWORD=CiTestPassw0rd!}
${ERROR_TEXT}        Application error

*** Test Cases ***
Frontend Pages Render Without Application Errors
    [Tags]    ui
    FOR    ${path}    IN    /    /search    /admin/notes    /admin/activity-log
        Open App    ${path}
        Get Text    css=body    validate    "${ERROR_TEXT}" not in value
    END

Backend Accepts A Valid Student Sign In
    [Tags]    api
    ${cookie}=    Sign In    ${STUDENT_EMAIL}    ${PASSWORD}
    Should Not Be Empty    ${cookie}

Student Can List Courses
    [Tags]    api
    ${cookie}=    Sign In    ${STUDENT_EMAIL}    ${PASSWORD}
    ${status}    ${body}=    Api Request    GET    /courses    cookie=${cookie}
    Should Be Equal As Integers    ${status}    200
    ${trimmed}=    Evaluate    $body.strip()
    Should Start With    ${trimmed}    [
