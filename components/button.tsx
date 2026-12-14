import React, { FC, ReactNode } from "react";
import { twMerge } from "tailwind-merge";
import { workspacestate } from "@/state";
import { useRecoilState } from "recoil";

type Props = {
  children: ReactNode;
  onPress?: () => void;
  onClick?: () => void;
  classoverride?: string;
  loading?: boolean | false;
  workspace?: boolean | false;
  compact?: boolean | false;
  disabled?: boolean | false;
  type?: "button" | "submit" | "reset";
};

const Button: FC<Props> = ({
  children,
  onPress,
  onClick,
  loading,
  classoverride,
  workspace,
  compact,
  disabled,
  type = "button",
}) => {
  return (
    <button
      type={type}
      onClick={onPress || onClick}
      disabled={disabled}
      className={twMerge(
        `ml-auto inline-flex items-center justify-center gap-2 font-medium ${
          compact ? "h-9 px-3.5" : "h-10 px-5"
        } rounded-lg text-sm text-white shadow-sm ring-1 ring-inset ring-black/10 ${
          workspace ? "bg-primary hover:brightness-110" : "bg-[#D66C18] hover:bg-[#c05f12]"
        } disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary`,
        classoverride
      )}
    >
      {loading ? (
        <svg
          className="animate-spin mx-auto h-4 w-4 text-white"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          ></circle>
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          ></path>
        </svg>
      ) : (
        children
      )}
    </button>
  );
};

export default Button;