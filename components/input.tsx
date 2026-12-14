import React from "react";
import { UseFormRegister, useFormContext } from "react-hook-form";

type Props = {
	register?: UseFormRegister<any>;
	placeholder?: string;
	label?: string;
	append?: string;
	prepend?: string;
	disabled?: boolean;
	classoverride?: string;
	textarea?: boolean | false
	id?: string;
	type?: string | "text";
	value?: string
};

const Input = React.forwardRef<
	HTMLInputElement | HTMLTextAreaElement,
	Props & ReturnType<UseFormRegister<any>>
>(({ placeholder, label, classoverride = "", id, onChange, onBlur, name, type, textarea, append, prepend, disabled, value }, ref) => {
	const formContext = useFormContext();
	const errors = formContext ? (formContext.formState?.errors as any) : {};
	return (
		<div className="mb-4">
			{label &&
				<label htmlFor={id} className="mb-1.5 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
					{label}
				</label>
			}
			{!textarea ? <div className="flex flex-wrap items-stretch w-full mb-0 relative">
				{prepend && (
					<div className="flex -ml-px">
						<span className="flex items-center leading-normal rounded-l-lg border border-r-0 border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 whitespace-nowrap text-zinc-500 dark:text-zinc-400 text-sm">{prepend}</span>
					</div>
				)}
				<input
					id={id}
					placeholder={placeholder}
					disabled={disabled}
					type={type}
					onChange={onChange}
					onBlur={onBlur}
					name={name}
					value={value}
					ref={(ref as any)}
					className={
						`block w-full flex-1 h-10 px-3 text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 bg-white dark:bg-zinc-900 border ${errors[name] ? 'border-red-500' : 'border-zinc-300 dark:border-zinc-700'} rounded-lg disabled:bg-zinc-100 dark:disabled:bg-zinc-800 disabled:text-zinc-500 focus:outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/20 ${prepend ? 'rounded-l-none' : ''} ${append ? 'rounded-r-none' : ''} ` + classoverride
					}
				/>
				{append && (
					<div className="flex -mr-px">
						<span className="flex items-center leading-normal rounded-r-lg border border-l-0 border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 whitespace-nowrap text-zinc-500 dark:text-zinc-400 text-sm">{append}</span>
					</div>
				)}
			</div> : <textarea
				id={id}
				placeholder={placeholder}
				onChange={onChange}
				onBlur={onBlur}
				name={name}
				ref={(ref as any)}
				value={value}
				className={
					"block w-full px-3 py-2 text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 bg-white dark:bg-zinc-900 border rounded-lg focus:outline-none focus:ring-[3px] " + (errors[name] ? "border-red-500 focus:ring-red-500/20" : "border-zinc-300 dark:border-zinc-700 focus:border-primary focus:ring-primary/20") + " " + classoverride
				}
			/>}
			{errors[name] && (
				<p className="mt-1.5 text-sm text-red-500">{(errors[name]?.message as string)}</p>
			)}
		</div>
	)
});

Input.displayName = "Input";

export default Input;
