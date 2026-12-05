*** Settings ***
Library           api_client.py
Resource          ../resources/app_common.resource
Test Tags         authorization

*** Variables ***
${STUDENT_ONE}         %{TEST_STUDENT_EMAIL=student1@dlsu.edu.ph}
${STUDENT_TWO}         %{TEST_STUDENT_TWO_EMAIL=student2@dlsu.edu.ph}
${PASSWORD}            %{TEST_PASSWORD=CiTestPassw0rd!}
${FORGED_COOKIE}       better-auth.session_token=forged-value

*** Test Cases ***
Guest Cannot Read Profile
    [Tags]    api
    ${status}    ${body}=    Api Request    GET    /users/me
    Access Should Be Denied    ${status}

Guest Cannot Update Profile
    [Tags]    api
    ${payload}=    Create Dictionary    bio=hacked
    ${status}    ${body}=    Api Request    PATCH    /users/me    body=${payload}
    Access Should Be Denied    ${status}

Guest Cannot Upload An Avatar
    [Tags]    api
    ${status}    ${body}=    Api Request    POST    /users/me/avatar
    Access Should Be Denied    ${status}

Non-DLSU Email Cannot Sign Up
    [Tags]    api
    ${status}    ${body}=    Sign Up    Outsider    outsider@gmail.com    ${PASSWORD}
    Should Be Equal As Integers    ${status}    400
    Should Contain    ${body}    DLSU

Student Can Sign In And Read Own Profile
    [Tags]    api
    ${cookie}=    Sign In    ${STUDENT_ONE}    ${PASSWORD}
    ${status}    ${body}=    Api Request    GET    /users/me    cookie=${cookie}
    Should Be Equal As Integers    ${status}    200
    Should Not Be Empty    ${body}

*** Keywords ***
Access Should Be Denied
    [Arguments]    ${status}
    Should Be True    $status in (401, 403)
    ...    Expected 401 or 403 but got ${status}
