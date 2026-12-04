"use client";
import { useEffect } from "react";
import LoginForm from "@/app/login/page";
/** The Profile route hosts sign-in whenever its server-side session check fails. */
export function ProfileSignIn(){
  useEffect(()=>{queueMicrotask(()=>window.dispatchEvent(new Event("ascend:auth-required")));},[]);
  return <LoginForm/>;
}
